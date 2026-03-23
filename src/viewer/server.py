"""SkyNav 3D Viewer — aiohttp server with WebSocket telemetry + CesiumJS frontend."""

from __future__ import annotations

import asyncio
import logging
import os
import signal
import sys
from pathlib import Path

from aiohttp import web

# Add src to path so simulator imports work
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Load .env file if it exists
try:
    from dotenv import load_dotenv
    env_path = Path(__file__).resolve().parent.parent.parent / ".env"
    if env_path.exists():
        load_dotenv(env_path)
        print(f"Loaded environment from {env_path}")
except ImportError:
    pass  # python-dotenv not installed, rely on environment variables

from simulator.balloon import generate_telemetry, init_flight_state, tick_balloon
from simulator.config import compute_flight_profiles, create_publisher, load_config
from simulator.models import FlightPhase, FlightState
from simulator.publisher import MultiPublisher
from simulator.scenarios import get_scenario_config, randomize_wind_layers
from simulator.websocket_publisher import WebSocketPublisher

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger(__name__)

VIEWER_DIR = Path(__file__).resolve().parent

# Shared state
ws_publisher = WebSocketPublisher()
sim_task: asyncio.Task | None = None

# Alert overrides: balloon_id -> {propane_override, wind_multiplier, descent_forced}
alert_overrides: dict[str, dict] = {}


def _build_publisher(ws: WebSocketPublisher) -> MultiPublisher:
    """Build a MultiPublisher: always WebSocket, plus EventHub if configured."""
    config = load_config()
    eh_pub = create_publisher(config)  # EventHubPublisher or ConsolePublisher
    logger.info("Publishers: WebSocket + %s", type(eh_pub).__name__)
    return MultiPublisher([ws, eh_pub])


async def run_simulation_loop() -> None:
    """Run the flight simulation, broadcasting via WebSocket + EventHub."""
    config = load_config()
    scenario = get_scenario_config(config.scenario)
    profiles = compute_flight_profiles(
        len(config.balloons),
        cruise_altitude_range=scenario.cruise_altitude_range,
    )

    states = {}
    balloon_configs = {b.balloon_id: b for b in config.balloons}
    per_balloon_wind = {}
    per_balloon_burn = {}
    per_balloon_altitude = {}

    for i, b in enumerate(config.balloons):
        profile = profiles[i]
        states[b.balloon_id] = init_flight_state(
            b,
            launch_delay_s=profile["launch_delay_s"],
            cruise_duration_s=profile["cruise_duration_s"],
        )
        per_balloon_wind[b.balloon_id] = randomize_wind_layers(
            scenario.wind_layers, seed=hash(b.balloon_id),
        )
        per_balloon_burn[b.balloon_id] = profile["propane_burn_multiplier"]
        per_balloon_altitude[b.balloon_id] = profile["cruise_altitude_m"]
        logger.info(
            "  %s (%s) delay=%.0fs cruise=%.0fs burn=%.2f alt=%.0fm",
            b.balloon_id, b.name,
            profile["launch_delay_s"], profile["cruise_duration_s"],
            profile["propane_burn_multiplier"], profile["cruise_altitude_m"],
        )

    publisher = _build_publisher(ws_publisher)
    logger.info("Simulation started: %d balloons, scenario=%s", len(config.balloons), config.scenario)

    tick = 0
    while True:
        payloads = []
        all_landed = True

        for bid, state in states.items():
            if state.phase != FlightPhase.LANDED:
                all_landed = False
                
                # Apply alert overrides if any
                current_state = state
                wind_layers_to_use = per_balloon_wind[bid]
                
                if bid in alert_overrides:
                    override = alert_overrides[bid]
                    
                    # Low propane alert: override propane level
                    if "propane_override" in override:
                        current_state = FlightState(
                            **{**state.model_dump(), "propane_level_pct": override["propane_override"]}
                        )
                        # Keep override active until balloon lands
                        if state.phase == FlightPhase.LANDED:
                            del override["propane_override"]
                    
                    # Force descent alert
                    if override.get("force_descent") and state.phase in (FlightPhase.ASCENDING, FlightPhase.CRUISING):
                        current_state = FlightState(
                            **{**current_state.model_dump(), "phase": FlightPhase.DESCENDING, "elapsed_s": 0.0}
                        )
                        # Clear once descent is initiated
                        override["force_descent"] = False
                    
                    # Strong wind alert: amplify wind (applied in generate_telemetry)
                    if override.get("wind_multiplier"):
                        # Clear wind override when balloon lands
                        if state.phase == FlightPhase.LANDED:
                            del override["wind_multiplier"]
                        else:
                            # Create amplified wind layers
                            from simulator.models import WindLayer
                            wind_layers_to_use = [
                                WindLayer(
                                    altitude_min_m=w.altitude_min_m,
                                    altitude_max_m=w.altitude_max_m,
                                    base_speed_kmh=min(w.base_speed_kmh * override["wind_multiplier"], 60.0),
                                    base_direction_deg=w.base_direction_deg,
                                    gust_intensity=min(w.gust_intensity * 2, 1.0),
                                )
                                for w in per_balloon_wind[bid]
                            ]
                
                states[bid] = tick_balloon(
                    current_state,
                    wind_layers_to_use,
                    dt=config.emit_interval_s,
                    propane_burn_multiplier=per_balloon_burn[bid],
                    cruise_altitude=per_balloon_altitude[bid],
                )
            payload = generate_telemetry(
                states[bid], balloon_configs[bid], per_balloon_wind[bid]
            )
            payloads.append(payload)

        await publisher.publish(payloads)
        tick += 1

        if tick % 12 == 0:  # log every minute (at 5s interval)
            active = sum(1 for s in states.values() if s.phase != FlightPhase.LANDED)
            logger.info("Tick %d — %d/%d balloons active", tick, active, len(states))

        if all_landed:
            logger.info("All balloons landed. Simulation complete.")
            # Send a final "done" message
            import json
            for ws in list(ws_publisher._clients):
                try:
                    await ws.send_str(json.dumps({"event": "simulation_complete"}))
                except Exception:
                    pass
            await publisher.close()
            break

        await asyncio.sleep(config.emit_interval_s)


async def websocket_handler(request: web.Request) -> web.WebSocketResponse:
    """Handle WebSocket connections from CesiumJS viewer."""
    ws = web.WebSocketResponse()
    await ws.prepare(request)
    ws_publisher.register(ws)

    try:
        async for msg in ws:
            if msg.type == web.WSMsgType.TEXT:
                data = msg.data
                # Handle JSON commands
                if data.startswith("{"):
                    import json
                    try:
                        cmd = json.loads(data)
                        if cmd.get("action") == "trigger_alert":
                            balloon_id = cmd.get("balloon_id")
                            alert_type = cmd.get("alert_type")
                            if balloon_id and alert_type:
                                _apply_alert(balloon_id, alert_type)
                                logger.info("Alert triggered: %s on %s", alert_type, balloon_id)
                    except json.JSONDecodeError:
                        pass
                elif data == "start":
                    global sim_task
                    if sim_task is None or sim_task.done():
                        alert_overrides.clear()  # Reset alerts on new simulation
                        sim_task = asyncio.create_task(run_simulation_loop())
                        logger.info("Simulation started by client")
            elif msg.type == web.WSMsgType.ERROR:
                logger.error("WebSocket error: %s", ws.exception())
    finally:
        ws_publisher.unregister(ws)

    return ws


def _apply_alert(balloon_id: str, alert_type: str) -> None:
    """Apply alert override to a balloon's simulation state."""
    if balloon_id not in alert_overrides:
        alert_overrides[balloon_id] = {}
    
    override = alert_overrides[balloon_id]
    
    if alert_type == "low_propane":
        # Set propane to critical level (15%) to trigger low_fuel alert
        override["propane_override"] = 15.0
    elif alert_type == "rapid_descent":
        # Force immediate descent
        override["force_descent"] = True
    elif alert_type == "strong_wind":
        # Multiply wind speed by 3x to simulate sudden strong gusts
        override["wind_multiplier"] = 3.0


async def index_handler(request: web.Request) -> web.Response:
    """Serve the CesiumJS viewer HTML with injected Cesium token."""
    html = (VIEWER_DIR / "index.html").read_text(encoding="utf-8")
    token = os.environ.get("CESIUM_ION_TOKEN", "")
    if token:
        html = html.replace("'YOUR_CESIUM_ION_TOKEN'", repr(token))
    return web.Response(text=html, content_type="text/html")


def create_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", index_handler)
    app.router.add_get("/ws", websocket_handler)
    app.router.add_static("/static/", VIEWER_DIR / "static", show_index=False)
    return app


def main() -> None:
    port = int(os.environ.get("SKYNAV_VIEWER_PORT", "8080"))
    fleet_size = os.environ.get("SKYNAV_FLEET_SIZE", "20")
    os.environ.setdefault("SKYNAV_FLEET_SIZE", fleet_size)
    
    app = create_app()
    logger.info("SkyNav 3D Viewer starting on http://localhost:%d", port)
    logger.info("Open your browser and click 'Start Simulation'")
    web.run_app(app, host="127.0.0.1", port=port, print=None)


if __name__ == "__main__":
    main()
