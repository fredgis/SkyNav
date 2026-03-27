"""SkyNav Cesium 3D Viewer — WebSocket bridge + HTTP server.

Runs the balloon simulator and broadcasts telemetry to CesiumJS via WebSocket.
Also serves the viewer HTML on HTTP.

Usage:
    python -m viewer.server          # defaults: ws://localhost:8765, http://localhost:8080
    python -m viewer.server --http-port 8080 --ws-port 8765
"""

from __future__ import annotations

import asyncio
import http.server
import json
import logging
import os
import signal
import sys
import threading
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger(__name__)

VIEWER_DIR = Path(__file__).resolve().parent
WS_PORT = 8765
HTTP_PORT = 8080


# ---------- WebSocket server ----------

async def run_viewer(ws_port: int = WS_PORT) -> None:
    """Run simulator + WebSocket broadcaster."""
    try:
        import websockets
    except ImportError:
        logger.error("websockets not installed. Run: pip install websockets")
        sys.exit(1)

    from simulator.balloon import generate_telemetry, init_flight_state, tick_balloon
    from simulator.config import load_config
    from simulator.models import FlightPhase
    from simulator.scenarios import get_scenario_config

    config = load_config()
    scenario = get_scenario_config(config.scenario)
    wind_layers = scenario.wind_layers

    logger.info(
        "Viewer: %d balloon(s), scenario=%s, interval=%.1fs",
        len(config.balloons),
        config.scenario,
        config.emit_interval_s,
    )

    states = {b.balloon_id: init_flight_state(b) for b in config.balloons}
    balloon_configs = {b.balloon_id: b for b in config.balloons}

    clients: set = set()

    async def ws_handler(websocket):
        clients.add(websocket)
        remote = websocket.remote_address
        logger.info("Client connected: %s", remote)
        try:
            async for _ in websocket:
                pass  # keep alive; we only push data
        finally:
            clients.discard(websocket)
            logger.info("Client disconnected: %s", remote)

    shutdown = asyncio.Event()

    def _handle_signal() -> None:
        logger.info("Shutdown signal received")
        shutdown.set()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, _handle_signal)
        except NotImplementedError:
            pass

    async with websockets.serve(ws_handler, "0.0.0.0", ws_port):
        logger.info("WebSocket server on ws://localhost:%d", ws_port)

        while not shutdown.is_set():
            payloads = []
            all_landed = True

            for bid, state in states.items():
                if state.phase != FlightPhase.LANDED:
                    all_landed = False
                    states[bid] = tick_balloon(
                        state,
                        wind_layers,
                        dt=config.emit_interval_s,
                        propane_burn_multiplier=scenario.propane_burn_multiplier,
                        cruise_altitude=sum(scenario.cruise_altitude_range) / 2,
                    )

                payload = generate_telemetry(
                    states[bid], balloon_configs[bid], wind_layers
                )
                payloads.append(payload)

            # Broadcast to all WebSocket clients
            if clients:
                message = json.dumps([p.model_dump(mode="json") for p in payloads], default=str)
                dead = set()
                for ws in clients.copy():
                    try:
                        await ws.send(message)
                    except Exception:
                        dead.add(ws)
                clients -= dead

            if all_landed:
                logger.info("All balloons landed. Simulation complete.")
                break

            try:
                await asyncio.wait_for(shutdown.wait(), timeout=config.emit_interval_s)
            except asyncio.TimeoutError:
                pass

    logger.info("Viewer server stopped.")


# ---------- HTTP server (serves index.html) ----------

def start_http_server(port: int = HTTP_PORT) -> None:
    """Serve the viewer HTML on a simple HTTP server (runs in a thread)."""

    cesium_token = os.environ.get("CESIUM_ION_TOKEN", "YOUR_CESIUM_ION_TOKEN")

    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(VIEWER_DIR), **kwargs)

        def do_GET(self):
            # Inject Cesium token into index.html
            path = self.path.split("?")[0].rstrip("/")
            if path in ("", "/index.html"):
                index_path = VIEWER_DIR / "index.html"
                html = index_path.read_text(encoding="utf-8")
                html = html.replace("YOUR_CESIUM_ION_TOKEN", cesium_token)
                encoded = html.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(encoded)))
                self.end_headers()
                self.wfile.write(encoded)
            else:
                super().do_GET()

        def log_message(self, fmt, *args):
            logger.info("HTTP: " + fmt % args)

    server = http.server.HTTPServer(("0.0.0.0", port), Handler)
    logger.info("HTTP server on http://localhost:%d/index.html", port)
    server.serve_forever()


# ---------- Main ----------

def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="SkyNav Cesium 3D Viewer")
    parser.add_argument("--http-port", type=int, default=HTTP_PORT)
    parser.add_argument("--ws-port", type=int, default=WS_PORT)
    args = parser.parse_args()

    # Start HTTP server in background thread
    http_thread = threading.Thread(
        target=start_http_server, args=(args.http_port,), daemon=True
    )
    http_thread.start()

    # Run async WebSocket + simulator
    try:
        asyncio.run(run_viewer(ws_port=args.ws_port))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
