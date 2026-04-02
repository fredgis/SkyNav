"""Balloon simulation engine — flight phase state machine and physics."""

from __future__ import annotations

import math
import random
from datetime import datetime, timezone

from simulator.models import (
    BalloonConfig,
    FlightPhase,
    FlightState,
    LAUNCH_SITES,
    LOIRE_LAT_MIN,
    LOIRE_LAT_MAX,
    LOIRE_LON_MIN,
    LOIRE_LON_MAX,
    TelemetryPayload,
    WindLayer,
)
from simulator.wind import get_wind_at_altitude

# Phase transition parameters
WARMUP_DURATION_S = 45.0        # Preflight warmup
ASCENT_RATE_MPS = 3.0           # Meters per second during ascent
DESCENT_RATE_MPS = 2.5          # Meters per second during descent
TARGET_CRUISE_ALT_M = 450.0    # Default cruising altitude
CRUISE_DURATION_S = 600.0      # 10 minutes of cruising
PROPANE_BURN_ASCENDING = 0.15   # % per second during ascent
PROPANE_BURN_CRUISING = 0.02    # % per second during cruise
PROPANE_CRITICAL_PCT = 20.0     # Trigger descent below this
TEMP_GROUND_C = 18.0            # Ground temperature
TEMP_LAPSE_RATE = 6.5 / 1000.0  # °C decrease per meter

# Tick counter for wind variation
_tick_counter: dict[str, int] = {}


def tick_balloon(
    state: FlightState,
    wind_layers: list[WindLayer],
    dt: float = 5.0,
    *,
    propane_burn_multiplier: float = 1.0,
    cruise_altitude: float = TARGET_CRUISE_ALT_M,
) -> FlightState:
    """Advance balloon state by one tick (dt seconds).

    Returns a new FlightState with updated position, altitude, propane, etc.
    """
    balloon_id = state.balloon_id
    _tick_counter.setdefault(balloon_id, 0)
    _tick_counter[balloon_id] += 1
    tick = _tick_counter[balloon_id]

    global_elapsed = state.global_elapsed_s + dt

    # Before launch delay: stay grounded, don't advance phase
    if state.phase == FlightPhase.PREFLIGHT and global_elapsed < state.launch_delay_s:
        return FlightState(
            balloon_id=balloon_id,
            phase=FlightPhase.PREFLIGHT,
            latitude=state.latitude,
            longitude=state.longitude,
            altitude_m=0.0,
            heading_deg=0.0,
            speed_kmh=0.0,
            propane_level_pct=state.propane_level_pct,
            vertical_speed_mps=0.0,
            elapsed_s=0.0,
            waypoint_index=state.waypoint_index,
            battery_pct=state.battery_pct,
            launch_delay_s=state.launch_delay_s,
            cruise_duration_s=state.cruise_duration_s,
            global_elapsed_s=round(global_elapsed, 1),
        )

    phase = state.phase
    altitude = state.altitude_m
    propane = state.propane_level_pct
    elapsed = state.elapsed_s + dt
    waypoint_index = state.waypoint_index
    vertical_speed = state.vertical_speed_mps

    # Get wind at current altitude
    wind = get_wind_at_altitude(altitude, wind_layers, tick=tick)
    wind_speed = wind["speed_kmh"]
    wind_dir = wind["direction_deg"]

    cruise_dur = state.cruise_duration_s

    # Phase transitions
    if phase == FlightPhase.PREFLIGHT:
        if elapsed >= WARMUP_DURATION_S:
            phase = FlightPhase.ASCENDING
            elapsed = 0.0

    elif phase == FlightPhase.ASCENDING:
        altitude += ASCENT_RATE_MPS * dt
        propane -= PROPANE_BURN_ASCENDING * dt * propane_burn_multiplier
        vertical_speed = ASCENT_RATE_MPS

        if altitude >= cruise_altitude:
            altitude = cruise_altitude
            phase = FlightPhase.CRUISING
            elapsed = 0.0
            vertical_speed = 0.0

    elif phase == FlightPhase.CRUISING:
        propane -= PROPANE_BURN_CRUISING * dt * propane_burn_multiplier
        vertical_speed = 0.0

        if elapsed >= cruise_dur or propane < PROPANE_CRITICAL_PCT:
            phase = FlightPhase.DESCENDING
            elapsed = 0.0

    elif phase == FlightPhase.DESCENDING:
        altitude -= DESCENT_RATE_MPS * dt
        vertical_speed = -DESCENT_RATE_MPS

        if altitude <= 0:
            altitude = 0.0
            phase = FlightPhase.LANDED
            vertical_speed = 0.0

    # Emergency propane check (from any active phase)
    if propane < PROPANE_CRITICAL_PCT and phase in (FlightPhase.ASCENDING, FlightPhase.CRUISING):
        phase = FlightPhase.DESCENDING
        elapsed = 0.0

    # Clamp propane
    propane = max(0.0, min(100.0, propane))
    altitude = max(0.0, altitude)

    # Battery drain: 0.1–0.3% per tick for equipped balloons
    battery = state.battery_pct
    if battery is not None:
        battery = max(0.0, battery - random.uniform(0.1, 0.3))

    # Compute horizontal movement from wind
    # Hot air balloons drift passively with the wind (no propulsion)
    # Typical flight: 5-15 km/h for 1-2 hours = 10-30 km total distance
    wind_rad = math.radians(wind_dir)
    # Convert wind speed to displacement: km/h → km/tick → degrees
    # 1 degree latitude ≈ 111 km, 1 degree longitude ≈ 111 km × cos(lat) ≈ 76 km at Loire Valley (~47°N)
    km_per_tick = wind_speed / 3600.0 * dt  # km traveled this tick
    drift_lat = (km_per_tick / 111.32) * math.cos(wind_rad)
    drift_lon = (km_per_tick / 76.0) * math.sin(wind_rad)  # adjusted for Loire Valley latitude

    # Incremental position update (accumulate drift from current position)
    new_lat = state.latitude + drift_lat
    new_lon = state.longitude + drift_lon

    # Clamp to Loire Valley operational bounds
    new_lat = max(LOIRE_LAT_MIN, min(LOIRE_LAT_MAX, new_lat))
    new_lon = max(LOIRE_LON_MIN, min(LOIRE_LON_MAX, new_lon))

    # Speed: approximated from wind
    speed = wind_speed * 0.8 if phase not in (FlightPhase.PREFLIGHT, FlightPhase.LANDED) else 0.0
    heading = wind_dir if phase not in (FlightPhase.PREFLIGHT, FlightPhase.LANDED) else 0.0

    return FlightState(
        balloon_id=balloon_id,
        phase=phase,
        latitude=new_lat,
        longitude=new_lon,
        altitude_m=round(altitude, 1),
        heading_deg=round(heading % 360, 1),
        speed_kmh=round(speed, 1),
        propane_level_pct=round(propane, 2),
        vertical_speed_mps=round(vertical_speed, 2),
        elapsed_s=round(elapsed, 1),
        waypoint_index=waypoint_index,
        battery_pct=round(battery, 1) if battery is not None else None,
        launch_delay_s=state.launch_delay_s,
        cruise_duration_s=state.cruise_duration_s,
        global_elapsed_s=round(global_elapsed, 1),
    )


def generate_telemetry(
    state: FlightState,
    config: BalloonConfig,
    wind_layers: list[WindLayer],
) -> TelemetryPayload:
    """Create a TelemetryPayload from current flight state and config."""
    tick = _tick_counter.get(state.balloon_id, 0)
    wind = get_wind_at_altitude(state.altitude_m, wind_layers, tick=tick)

    temperature = TEMP_GROUND_C - TEMP_LAPSE_RATE * state.altitude_m

    return TelemetryPayload(
        balloon_id=state.balloon_id,
        timestamp=datetime.now(timezone.utc),
        latitude=state.latitude,
        longitude=state.longitude,
        altitude_m=state.altitude_m,
        heading_deg=state.heading_deg,
        speed_kmh=state.speed_kmh,
        wind_speed_kmh=round(wind["speed_kmh"], 1),
        wind_direction_deg=round(wind["direction_deg"], 1),
        temperature_c=round(temperature, 1),
        propane_level_pct=state.propane_level_pct,
        passenger_count=min(config.max_passengers, random.randint(2, config.max_passengers)),
        flight_phase=state.phase.value,
        pilot_name=config.pilot_name,
        battery_pct=state.battery_pct,
    )


def init_flight_state(
    config: BalloonConfig,
    *,
    launch_delay_s: float = 0.0,
    cruise_duration_s: float = CRUISE_DURATION_S,
) -> FlightState:
    """Create initial FlightState from a BalloonConfig."""
    site = LAUNCH_SITES[config.launch_site]
    # Reset tick counter for this balloon
    _tick_counter[config.balloon_id] = 0
    return FlightState(
        balloon_id=config.balloon_id,
        phase=FlightPhase.PREFLIGHT,
        latitude=site.latitude,
        longitude=site.longitude,
        altitude_m=0.0,
        heading_deg=0.0,
        speed_kmh=0.0,
        propane_level_pct=100.0,
        vertical_speed_mps=0.0,
        elapsed_s=0.0,
        waypoint_index=0,
        battery_pct=100.0,
        launch_delay_s=launch_delay_s,
        cruise_duration_s=cruise_duration_s,
    )
