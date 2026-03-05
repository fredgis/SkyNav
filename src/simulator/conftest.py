"""Shared pytest fixtures for the SkyNav simulator test suite."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from simulator.models import (
    AMBOISE,
    CHENONCEAU,
    CHAUMONT,
    BalloonConfig,
    FleetConfig,
    FlightPhase,
    FlightState,
    ScenarioConfig,
    TelemetryPayload,
    WindLayer,
)


@pytest.fixture
def sample_balloon_config() -> BalloonConfig:
    return BalloonConfig(
        balloon_id="B-001",
        name="Le Roi Soleil",
        envelope_type="Cameron A-210",
        max_passengers=6,
        propane_capacity_kg=80.0,
        launch_site="Amboise",
        pilot_name="Jean-Pierre Blanchard",
    )


@pytest.fixture
def sample_telemetry() -> TelemetryPayload:
    return TelemetryPayload(
        balloon_id="B-001",
        timestamp=datetime(2026, 3, 5, 8, 30, 15, tzinfo=timezone.utc),
        latitude=47.413,
        longitude=0.985,
        altitude_m=425.3,
        heading_deg=127.5,
        speed_kmh=12.8,
        wind_speed_kmh=15.2,
        wind_direction_deg=230.0,
        temperature_c=14.5,
        propane_level_pct=72.1,
        passenger_count=4,
        flight_phase="cruising",
        pilot_name="Jean-Pierre Blanchard",
    )


@pytest.fixture
def sample_flight_state() -> FlightState:
    return FlightState(
        balloon_id="B-001",
        phase=FlightPhase.PREFLIGHT,
        latitude=47.413,
        longitude=0.985,
        altitude_m=0.0,
        heading_deg=0.0,
        speed_kmh=0.0,
        propane_level_pct=100.0,
        vertical_speed_mps=0.0,
        elapsed_s=0.0,
        waypoint_index=0,
    )


@pytest.fixture
def sample_wind_layers() -> list[WindLayer]:
    return [
        WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=5.0, base_direction_deg=180.0, gust_intensity=0.1),
        WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=10.0, base_direction_deg=210.0, gust_intensity=0.2),
        WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=18.0, base_direction_deg=250.0, gust_intensity=0.3),
        WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=25.0, base_direction_deg=270.0, gust_intensity=0.4),
    ]


@pytest.fixture
def sample_fleet_config(sample_balloon_config: BalloonConfig) -> FleetConfig:
    return FleetConfig(
        balloons=[
            sample_balloon_config,
            BalloonConfig(
                balloon_id="B-002",
                name="Belle Étoile",
                envelope_type="Ultramagic N-355",
                max_passengers=8,
                propane_capacity_kg=100.0,
                launch_site="Chenonceau",
                pilot_name="Sophie Duval",
            ),
            BalloonConfig(
                balloon_id="B-003",
                name="Loire Majestueuse",
                envelope_type="Kubicek BB30Z",
                max_passengers=4,
                propane_capacity_kg=60.0,
                launch_site="Chaumont-sur-Loire",
                pilot_name="Antoine Lefèvre",
            ),
        ],
        emit_interval_s=5.0,
        scenario="normal",
    )


@pytest.fixture
def sample_scenario_config(sample_wind_layers: list[WindLayer]) -> ScenarioConfig:
    return ScenarioConfig(
        name="normal",
        wind_layers=sample_wind_layers,
        max_wind_speed_kmh=20.0,
        propane_burn_multiplier=1.0,
        emergency_propane_drop=False,
        cruise_altitude_range=(300.0, 600.0),
    )
