"""Flight scenario presets — normal, strong_wind, emergency, plus Activator test scenarios."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from simulator.models import ScenarioConfig, TelemetryPayload, WindLayer

# ---------------------------------------------------------------------------
# Normal scenario — calm conditions
# ---------------------------------------------------------------------------

_NORMAL_LAYERS = [
    WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=5.0, base_direction_deg=180.0, gust_intensity=0.1),
    WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=8.0, base_direction_deg=200.0, gust_intensity=0.1),
    WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=12.0, base_direction_deg=220.0, gust_intensity=0.15),
    WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=18.0, base_direction_deg=240.0, gust_intensity=0.2),
]

NORMAL = ScenarioConfig(
    name="normal",
    wind_layers=_NORMAL_LAYERS,
    max_wind_speed_kmh=20.0,
    propane_burn_multiplier=1.0,
    emergency_propane_drop=False,
    cruise_altitude_range=(300.0, 600.0),
)

# ---------------------------------------------------------------------------
# Strong wind scenario — gusts exceeding 25 km/h
# ---------------------------------------------------------------------------

_STRONG_WIND_LAYERS = [
    WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=15.0, base_direction_deg=190.0, gust_intensity=0.4),
    WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=22.0, base_direction_deg=210.0, gust_intensity=0.5),
    WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=30.0, base_direction_deg=250.0, gust_intensity=0.6),
    WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=40.0, base_direction_deg=270.0, gust_intensity=0.7),
]

STRONG_WIND = ScenarioConfig(
    name="strong_wind",
    wind_layers=_STRONG_WIND_LAYERS,
    max_wind_speed_kmh=50.0,
    propane_burn_multiplier=1.3,
    emergency_propane_drop=False,
    cruise_altitude_range=(200.0, 400.0),
)

# ---------------------------------------------------------------------------
# Emergency scenario — rapid propane loss
# ---------------------------------------------------------------------------

_EMERGENCY_LAYERS = [
    WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=8.0, base_direction_deg=180.0, gust_intensity=0.15),
    WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=12.0, base_direction_deg=200.0, gust_intensity=0.2),
    WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=16.0, base_direction_deg=230.0, gust_intensity=0.25),
    WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=20.0, base_direction_deg=250.0, gust_intensity=0.3),
]

EMERGENCY = ScenarioConfig(
    name="emergency",
    wind_layers=_EMERGENCY_LAYERS,
    max_wind_speed_kmh=25.0,
    propane_burn_multiplier=2.5,
    emergency_propane_drop=True,
    cruise_altitude_range=(300.0, 500.0),
)

# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------

_SCENARIOS: dict[str, ScenarioConfig] = {
    "normal": NORMAL,
    "strong_wind": STRONG_WIND,
    "emergency": EMERGENCY,
}


def get_scenario_config(name: str) -> ScenarioConfig:
    """Get a scenario config by name."""
    if name not in _SCENARIOS:
        raise ValueError(f"Unknown scenario: {name}. Available: {list(_SCENARIOS.keys())}")
    return _SCENARIOS[name]


# ===========================================================================
# Activator rule test scenarios (spec 003)
# Each function returns a list of TelemetryPayload records that should
# trigger (or NOT trigger) the corresponding Activator rule.
# ===========================================================================

def rapid_descent_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with altitude decreasing at 4 m/s for 20 seconds.

    4 records at 5s intervals, starting at 800m, descending 20m each tick.
    Expected: triggers Rapid Descent rule (vertical_speed < -3 m/s, sustained 15s).
    """
    base_time = datetime(2026, 3, 17, 10, 0, 0, tzinfo=timezone.utc)
    records = []
    for i in range(4):
        records.append(TelemetryPayload(
            balloon_id="B-001",
            timestamp=base_time + timedelta(seconds=i * 5),
            latitude=47.35,
            longitude=1.02,
            altitude_m=800.0 - (i * 20.0),  # -20m per 5s = -4 m/s
            heading_deg=180.0,
            speed_kmh=5.0,
            wind_speed_kmh=8.0,
            wind_direction_deg=200.0,
            temperature_c=12.0,
            propane_level_pct=60.0,
            passenger_count=3,
            flight_phase="descending",
            pilot_name="Jean-Pierre Blanchard",
            battery_pct=85.0,
        ))
    return records


def strong_wind_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with wind_speed_kmh 26-31 for 35 seconds.

    7 records at 5s intervals with sustained high wind.
    Expected: triggers Strong Wind rule (wind > 25 km/h, sustained 30s).
    """
    base_time = datetime(2026, 3, 17, 10, 5, 0, tzinfo=timezone.utc)
    records = []
    wind_speeds = [26.5, 28.0, 27.5, 30.0, 29.0, 31.0, 28.5]
    for i, ws in enumerate(wind_speeds):
        records.append(TelemetryPayload(
            balloon_id="B-002",
            timestamp=base_time + timedelta(seconds=i * 5),
            latitude=47.30,
            longitude=0.95,
            altitude_m=450.0,
            heading_deg=210.0,
            speed_kmh=12.0,
            wind_speed_kmh=ws,
            wind_direction_deg=250.0,
            temperature_c=10.0,
            propane_level_pct=55.0,
            passenger_count=4,
            flight_phase="cruising",
            pilot_name="Marie Curie",
            battery_pct=72.0,
        ))
    return records


def strong_wind_sub_threshold_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with wind_speed_kmh at 24 (below threshold).

    Expected: does NOT trigger Strong Wind rule.
    """
    base_time = datetime(2026, 3, 17, 10, 10, 0, tzinfo=timezone.utc)
    records = []
    for i in range(7):
        records.append(TelemetryPayload(
            balloon_id="B-003",
            timestamp=base_time + timedelta(seconds=i * 5),
            latitude=47.28,
            longitude=0.90,
            altitude_m=400.0,
            heading_deg=200.0,
            speed_kmh=10.0,
            wind_speed_kmh=24.0,
            wind_direction_deg=230.0,
            temperature_c=11.0,
            propane_level_pct=65.0,
            passenger_count=2,
            flight_phase="cruising",
            pilot_name="Louis Pasteur",
            battery_pct=90.0,
        ))
    return records


def restricted_zone_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with GPS within 1.5 km of Tours Airport CTR.

    Tours Airport CTR centroid: ~47.44°N, 0.73°E
    Balloon positioned at 47.45°N, 0.74°E (~1.3 km from centroid).
    Expected: triggers Restricted Zone Approach rule (distance < 2 km).
    """
    base_time = datetime(2026, 3, 17, 10, 15, 0, tzinfo=timezone.utc)
    return [TelemetryPayload(
        balloon_id="B-004",
        timestamp=base_time,
        latitude=47.45,
        longitude=0.74,
        altitude_m=350.0,
        heading_deg=270.0,
        speed_kmh=8.0,
        wind_speed_kmh=10.0,
        wind_direction_deg=180.0,
        temperature_c=14.0,
        propane_level_pct=50.0,
        passenger_count=3,
        flight_phase="cruising",
        pilot_name="Antoine de Saint-Exupéry",
        battery_pct=65.0,
    )]


def low_propane_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with propane_level_pct at 18%.

    Expected: triggers Low Propane rule (propane < 20%).
    """
    base_time = datetime(2026, 3, 17, 10, 20, 0, tzinfo=timezone.utc)
    return [TelemetryPayload(
        balloon_id="B-005",
        timestamp=base_time,
        latitude=47.40,
        longitude=1.10,
        altitude_m=300.0,
        heading_deg=150.0,
        speed_kmh=6.0,
        wind_speed_kmh=12.0,
        wind_direction_deg=190.0,
        temperature_c=13.0,
        propane_level_pct=18.0,
        passenger_count=4,
        flight_phase="cruising",
        pilot_name="Jules Verne",
        battery_pct=78.0,
    )]


def low_battery_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with battery_pct=12 (triggers) and battery_pct=None (no trigger).

    Expected: Low Battery rule fires for first record only.
    Second record (None) must NOT trigger (FR-031 backward compat).
    """
    base_time = datetime(2026, 3, 17, 10, 25, 0, tzinfo=timezone.utc)
    return [
        # Should trigger
        TelemetryPayload(
            balloon_id="B-006",
            timestamp=base_time,
            latitude=47.32,
            longitude=1.05,
            altitude_m=250.0,
            heading_deg=190.0,
            speed_kmh=7.0,
            wind_speed_kmh=9.0,
            wind_direction_deg=210.0,
            temperature_c=15.0,
            propane_level_pct=45.0,
            passenger_count=2,
            flight_phase="cruising",
            pilot_name="Gustave Eiffel",
            battery_pct=12.0,
        ),
        # Should NOT trigger (sensor not equipped)
        TelemetryPayload(
            balloon_id="B-007",
            timestamp=base_time,
            latitude=47.33,
            longitude=1.06,
            altitude_m=300.0,
            heading_deg=180.0,
            speed_kmh=8.0,
            wind_speed_kmh=10.0,
            wind_direction_deg=200.0,
            temperature_c=14.0,
            propane_level_pct=55.0,
            passenger_count=3,
            flight_phase="cruising",
            pilot_name="Victor Hugo",
            battery_pct=None,
        ),
    ]


def compound_scenario() -> list[TelemetryPayload]:
    """Generate telemetry with BOTH strong wind AND rapid descent simultaneously.

    One balloon with wind_speed_kmh=28 (sustained 35s) AND altitude descending
    at 4 m/s (sustained 20s). Both Strong Wind AND Rapid Descent rules should fire.
    """
    base_time = datetime(2026, 3, 17, 10, 30, 0, tzinfo=timezone.utc)
    records = []
    for i in range(7):
        records.append(TelemetryPayload(
            balloon_id="B-008",
            timestamp=base_time + timedelta(seconds=i * 5),
            latitude=47.38,
            longitude=0.98,
            altitude_m=700.0 - (i * 20.0),  # -4 m/s descent
            heading_deg=220.0,
            speed_kmh=15.0,
            wind_speed_kmh=28.0,  # sustained above 25
            wind_direction_deg=260.0,
            temperature_c=9.0,
            propane_level_pct=40.0,
            passenger_count=2,
            flight_phase="descending",
            pilot_name="Amelia Earhart",
            battery_pct=55.0,
        ))
    return records
