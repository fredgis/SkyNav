"""SkyNav IoT Telemetry Simulator — main entry point."""

from __future__ import annotations

import asyncio
import logging
import signal
import sys

from simulator.balloon import generate_telemetry, init_flight_state, tick_balloon
from simulator.config import compute_flight_profiles, create_publisher, load_config
from simulator.models import FlightPhase

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger(__name__)


async def run_simulation() -> None:
    """Run the telemetry simulation loop."""
    config = load_config()
    publisher = create_publisher(config)

    logger.info(
        "Starting SkyNav simulator: %d balloon(s), scenario=%s, interval=%.1fs",
        len(config.balloons),
        config.scenario,
        config.emit_interval_s,
    )
    for b in config.balloons:
        logger.info("  %s (%s) — %s, pilot: %s", b.balloon_id, b.name, b.launch_site, b.pilot_name)

    # Initialize flight states with staggered profiles
    from simulator.scenarios import get_scenario_config, randomize_wind_layers
    scenario = get_scenario_config(config.scenario)

    profiles = compute_flight_profiles(len(config.balloons))
    states: dict[str, object] = {}
    balloon_configs = {b.balloon_id: b for b in config.balloons}
    per_balloon_wind: dict[str, list] = {}
    per_balloon_burn: dict[str, float] = {}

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
        logger.info(
            "  %s (%s) — %s, pilot: %s | delay=%.0fs, cruise=%.0fs, burn=%.2f",
            b.balloon_id, b.name, b.launch_site, b.pilot_name,
            profile["launch_delay_s"], profile["cruise_duration_s"],
            profile["propane_burn_multiplier"],
        )

    # Shutdown handler
    shutdown = asyncio.Event()

    def _handle_signal() -> None:
        logger.info("Shutdown signal received")
        shutdown.set()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, _handle_signal)
        except NotImplementedError:
            # Windows doesn't support add_signal_handler for all signals
            pass

    try:
        while not shutdown.is_set():
            # Tick all active balloons
            payloads = []
            all_landed = True

            for bid, state in states.items():
                if state.phase != FlightPhase.LANDED:
                    all_landed = False
                    states[bid] = tick_balloon(
                        state,
                        per_balloon_wind[bid],
                        dt=config.emit_interval_s,
                        propane_burn_multiplier=per_balloon_burn[bid],
                        cruise_altitude=sum(scenario.cruise_altitude_range) / 2,
                    )

                payload = generate_telemetry(
                    states[bid], balloon_configs[bid], per_balloon_wind[bid]
                )
                payloads.append(payload)

            await publisher.publish(payloads)

            if all_landed:
                logger.info("All balloons have landed. Simulation complete.")
                break

            try:
                await asyncio.wait_for(shutdown.wait(), timeout=config.emit_interval_s)
            except asyncio.TimeoutError:
                pass

    except KeyboardInterrupt:
        logger.info("KeyboardInterrupt received")
    finally:
        await publisher.close()
        logger.info("Publisher closed. Goodbye.")


def main() -> None:
    """CLI entry point."""
    try:
        asyncio.run(run_simulation())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
