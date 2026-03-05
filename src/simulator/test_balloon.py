"""Tests for the balloon simulation engine — phase transitions and telemetry."""

from __future__ import annotations

import pytest

from simulator.models import (
    BalloonConfig,
    FlightPhase,
    FlightState,
    TelemetryPayload,
    WindLayer,
)


class TestBalloonEngine:
    """Flight phase transitions and physics."""

    def test_balloon_starts_in_preflight(self, sample_flight_state: FlightState) -> None:
        assert sample_flight_state.phase == FlightPhase.PREFLIGHT

    def test_preflight_to_ascending(
        self, sample_flight_state: FlightState, sample_wind_layers: list[WindLayer]
    ) -> None:
        """After warmup time, balloon transitions to ascending."""
        from simulator.balloon import tick_balloon

        state = sample_flight_state
        # Simulate enough ticks to pass warmup (30-60s, at 5s intervals = ~12 ticks max)
        for _ in range(15):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)

        assert state.phase == FlightPhase.ASCENDING

    def test_ascending_increases_altitude(
        self, sample_flight_state: FlightState, sample_wind_layers: list[WindLayer]
    ) -> None:
        """Altitude increases during ascending phase."""
        from simulator.balloon import tick_balloon

        state = sample_flight_state
        state.phase = FlightPhase.ASCENDING

        new_state = tick_balloon(state, sample_wind_layers, dt=5.0)
        assert new_state.altitude_m > state.altitude_m

    def test_descending_decreases_altitude(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """Altitude decreases during descending phase."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-001",
            phase=FlightPhase.DESCENDING,
            latitude=47.3,
            longitude=1.0,
            altitude_m=400.0,
            heading_deg=180.0,
            speed_kmh=10.0,
            propane_level_pct=50.0,
        )
        new_state = tick_balloon(state, sample_wind_layers, dt=5.0)
        assert new_state.altitude_m < state.altitude_m

    def test_full_flight_lifecycle(
        self, sample_flight_state: FlightState, sample_wind_layers: list[WindLayer]
    ) -> None:
        """Balloon completes preflight → ascending → cruising → descending → landed (SC-004)."""
        from simulator.balloon import tick_balloon

        state = sample_flight_state
        phases_seen: set[FlightPhase] = {state.phase}

        for _ in range(2000):  # ~2000 * 5s = ~2.8 hours simulated
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            phases_seen.add(state.phase)
            if state.phase == FlightPhase.LANDED:
                break

        assert FlightPhase.PREFLIGHT in phases_seen
        assert FlightPhase.ASCENDING in phases_seen
        assert FlightPhase.CRUISING in phases_seen
        assert FlightPhase.DESCENDING in phases_seen
        assert FlightPhase.LANDED in phases_seen

    def test_generate_telemetry_payload(
        self,
        sample_flight_state: FlightState,
        sample_balloon_config: BalloonConfig,
        sample_wind_layers: list[WindLayer],
    ) -> None:
        """FlightState can produce a valid TelemetryPayload."""
        from simulator.balloon import generate_telemetry

        payload = generate_telemetry(sample_flight_state, sample_balloon_config, sample_wind_layers)
        assert isinstance(payload, TelemetryPayload)
        assert payload.balloon_id == "B-001"
        assert payload.pilot_name == "Jean-Pierre Blanchard"
        assert payload.flight_phase == "preflight"


class TestPropanePhysics:
    """US3: Propane consumption and low-fuel behavior."""

    def test_propane_decreases_during_ascending(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """FR-008: Propane decreases during ascending phase."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-PROP-1",
            phase=FlightPhase.ASCENDING,
            latitude=47.3,
            longitude=1.0,
            altitude_m=100.0,
            heading_deg=180.0,
            speed_kmh=10.0,
            propane_level_pct=80.0,
        )
        new_state = tick_balloon(state, sample_wind_layers, dt=5.0)
        assert new_state.propane_level_pct < state.propane_level_pct

    def test_propane_below_20_triggers_descent(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """FR-009: Propane < 20% triggers transition to descending."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-PROP-2",
            phase=FlightPhase.CRUISING,
            latitude=47.3,
            longitude=1.0,
            altitude_m=400.0,
            heading_deg=180.0,
            speed_kmh=10.0,
            propane_level_pct=15.0,
            elapsed_s=10.0,
        )
        new_state = tick_balloon(state, sample_wind_layers, dt=5.0)
        assert new_state.phase == FlightPhase.DESCENDING

    def test_propane_never_below_zero(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """SC-005: Propane never goes below 0%."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-PROP-3",
            phase=FlightPhase.ASCENDING,
            latitude=47.3,
            longitude=1.0,
            altitude_m=100.0,
            heading_deg=180.0,
            speed_kmh=10.0,
            propane_level_pct=0.5,
        )
        for _ in range(50):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            assert state.propane_level_pct >= 0

    def test_propane_never_above_100(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """SC-005: Propane never exceeds 100%."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-PROP-4",
            phase=FlightPhase.PREFLIGHT,
            latitude=47.3,
            longitude=1.0,
            altitude_m=0.0,
            heading_deg=0.0,
            speed_kmh=0.0,
            propane_level_pct=100.0,
        )
        for _ in range(20):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            assert state.propane_level_pct <= 100


class TestSimulationValidation:
    """Phase 8: Full simulation validation against success criteria."""

    def test_sc004_full_lifecycle_all_phases(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """SC-004: Each balloon completes preflight→ascending→cruising→descending→landed."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-SC004",
            phase=FlightPhase.PREFLIGHT,
            latitude=47.413,
            longitude=0.985,
            altitude_m=0.0,
            heading_deg=0.0,
            speed_kmh=0.0,
            propane_level_pct=100.0,
        )
        phase_order: list[FlightPhase] = []
        last_phase = state.phase

        for _ in range(2000):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            if state.phase != last_phase:
                phase_order.append(state.phase)
                last_phase = state.phase
            if state.phase == FlightPhase.LANDED:
                break

        expected = [
            FlightPhase.ASCENDING,
            FlightPhase.CRUISING,
            FlightPhase.DESCENDING,
            FlightPhase.LANDED,
        ]
        assert phase_order == expected

    def test_sc005_propane_monotonic_decrease(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """SC-005: Propane monotonically decreases during active burn phases."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-SC005",
            phase=FlightPhase.ASCENDING,
            latitude=47.3,
            longitude=1.0,
            altitude_m=50.0,
            heading_deg=180.0,
            speed_kmh=10.0,
            propane_level_pct=90.0,
        )
        prev_propane = state.propane_level_pct
        for _ in range(30):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            if state.phase in (FlightPhase.ASCENDING, FlightPhase.CRUISING):
                assert state.propane_level_pct <= prev_propane
            prev_propane = state.propane_level_pct

    def test_sc006_wind_varies_by_altitude(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """SC-006: Wind at 200m and 800m show measurably different values."""
        from simulator.wind import get_wind_at_altitude

        w_low = get_wind_at_altitude(100.0, sample_wind_layers, tick=5)
        w_high = get_wind_at_altitude(750.0, sample_wind_layers, tick=5)

        differs = (
            w_low["speed_kmh"] != w_high["speed_kmh"]
            or w_low["direction_deg"] != w_high["direction_deg"]
        )
        assert differs, "Wind must differ between altitude layers"

    def test_sc003_gps_continuity(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """SC-003: Consecutive GPS positions are within 500m (no teleportation)."""
        import math
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-SC003",
            phase=FlightPhase.PREFLIGHT,
            latitude=47.413,
            longitude=0.985,
            altitude_m=0.0,
            heading_deg=0.0,
            speed_kmh=0.0,
            propane_level_pct=100.0,
        )

        for _ in range(200):
            prev_lat, prev_lon = state.latitude, state.longitude
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            dlat = (state.latitude - prev_lat) * 111_320
            dlon = (state.longitude - prev_lon) * 111_320 * math.cos(math.radians(prev_lat))
            dist = math.sqrt(dlat**2 + dlon**2)
            assert dist < 500, f"GPS jump of {dist:.0f}m exceeds 500m limit"

    def test_propane_zero_forces_landed(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """T035: Balloon with propane=0 must end in landed phase."""
        from simulator.balloon import tick_balloon

        state = FlightState(
            balloon_id="B-EDGE-1",
            phase=FlightPhase.ASCENDING,
            latitude=47.3,
            longitude=1.0,
            altitude_m=100.0,
            heading_deg=180.0,
            speed_kmh=10.0,
            propane_level_pct=1.0,
        )
        for _ in range(500):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            if state.phase == FlightPhase.LANDED:
                break
        assert state.phase == FlightPhase.LANDED
        assert state.altitude_m == 0.0

    def test_gps_boundary_clamping_under_wind_drift(
        self, sample_wind_layers: list[WindLayer]
    ) -> None:
        """T035: GPS stays within Loire Valley bounds even with wind drift."""
        from simulator.balloon import tick_balloon
        from simulator.models import LOIRE_LAT_MIN, LOIRE_LAT_MAX, LOIRE_LON_MIN, LOIRE_LON_MAX

        state = FlightState(
            balloon_id="B-EDGE-2",
            phase=FlightPhase.CRUISING,
            latitude=47.49,
            longitude=1.49,
            altitude_m=400.0,
            heading_deg=0.0,
            speed_kmh=10.0,
            propane_level_pct=80.0,
            elapsed_s=0.0,
        )
        for _ in range(100):
            state = tick_balloon(state, sample_wind_layers, dt=5.0)
            assert LOIRE_LAT_MIN <= state.latitude <= LOIRE_LAT_MAX
            assert LOIRE_LON_MIN <= state.longitude <= LOIRE_LON_MAX
