"""Tests for data models — validates constraints, cross-field rules, and enums."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from hypothesis import given, settings as hyp_settings, assume
from hypothesis import strategies as st
from pydantic import ValidationError

from simulator.models import (
    BalloonConfig,
    FlightPhase,
    FlightState,
    LaunchSite,
    LOIRE_LAT_MIN,
    LOIRE_LAT_MAX,
    LOIRE_LON_MIN,
    LOIRE_LON_MAX,
    TelemetryPayload,
    WindLayer,
)


# ---------------------------------------------------------------------------
# FlightPhase enum
# ---------------------------------------------------------------------------

class TestFlightPhase:
    def test_all_phases_exist(self) -> None:
        assert set(FlightPhase) == {
            FlightPhase.PREFLIGHT,
            FlightPhase.ASCENDING,
            FlightPhase.CRUISING,
            FlightPhase.DESCENDING,
            FlightPhase.LANDED,
        }

    def test_phase_values(self) -> None:
        assert FlightPhase.PREFLIGHT.value == "preflight"
        assert FlightPhase.LANDED.value == "landed"


# ---------------------------------------------------------------------------
# TelemetryPayload validation
# ---------------------------------------------------------------------------

def _valid_payload(**overrides: object) -> TelemetryPayload:
    defaults = dict(
        balloon_id="B-001",
        timestamp=datetime(2026, 3, 5, 8, 0, 0, tzinfo=timezone.utc),
        latitude=47.3,
        longitude=1.0,
        altitude_m=400.0,
        heading_deg=180.0,
        speed_kmh=10.0,
        wind_speed_kmh=12.0,
        wind_direction_deg=200.0,
        temperature_c=15.0,
        propane_level_pct=80.0,
        passenger_count=4,
        flight_phase="cruising",
        pilot_name="Jean-Pierre Blanchard",
    )
    defaults.update(overrides)
    return TelemetryPayload(**defaults)


class TestTelemetryPayloadValidation:
    def test_valid_payload_accepted(self) -> None:
        p = _valid_payload()
        assert p.balloon_id == "B-001"

    # --- Bound checks ---

    def test_rejects_latitude_too_low(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(latitude=-91)

    def test_rejects_latitude_too_high(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(latitude=91)

    def test_rejects_longitude_too_low(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(longitude=-181)

    def test_rejects_longitude_too_high(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(longitude=181)

    def test_rejects_negative_altitude(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(altitude_m=-1)

    def test_rejects_propane_below_zero(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(propane_level_pct=-1)

    def test_rejects_propane_above_100(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(propane_level_pct=101)

    # --- Cross-field validators ---

    def test_landed_requires_altitude_zero(self) -> None:
        with pytest.raises(ValidationError, match="altitude_m must be 0"):
            _valid_payload(flight_phase="landed", altitude_m=100)

    def test_landed_at_zero_accepted(self) -> None:
        p = _valid_payload(flight_phase="landed", altitude_m=0)
        assert p.flight_phase == "landed"

    def test_propane_zero_requires_landed(self) -> None:
        with pytest.raises(ValidationError, match="must be 'landed'"):
            _valid_payload(propane_level_pct=0, flight_phase="cruising", altitude_m=100)

    def test_propane_zero_landed_accepted(self) -> None:
        p = _valid_payload(propane_level_pct=0, flight_phase="landed", altitude_m=0)
        assert p.propane_level_pct == 0

    # --- Loire Valley bounds ---

    def test_rejects_latitude_outside_loire(self) -> None:
        with pytest.raises(ValidationError, match="Loire Valley"):
            _valid_payload(latitude=48.0)

    def test_rejects_longitude_outside_loire(self) -> None:
        with pytest.raises(ValidationError, match="Loire Valley"):
            _valid_payload(longitude=2.0)

    # --- battery_pct field (spec 003) ---

    def test_battery_pct_none_is_valid(self) -> None:
        """Backward compat: None means sensor not equipped."""
        p = _valid_payload(battery_pct=None)
        assert p.battery_pct is None

    def test_battery_pct_valid_value(self) -> None:
        p = _valid_payload(battery_pct=85.0)
        assert p.battery_pct == 85.0

    def test_battery_pct_zero_is_valid(self) -> None:
        p = _valid_payload(battery_pct=0.0)
        assert p.battery_pct == 0.0

    def test_battery_pct_hundred_is_valid(self) -> None:
        p = _valid_payload(battery_pct=100.0)
        assert p.battery_pct == 100.0

    def test_rejects_battery_pct_below_zero(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(battery_pct=-1)

    def test_rejects_battery_pct_above_100(self) -> None:
        with pytest.raises(ValidationError):
            _valid_payload(battery_pct=101)

    def test_serialization_includes_battery_pct_when_set(self) -> None:
        p = _valid_payload(battery_pct=72.5)
        data = p.model_dump()
        assert data["battery_pct"] == 72.5

    def test_serialization_includes_battery_pct_null_when_none(self) -> None:
        p = _valid_payload(battery_pct=None)
        data = p.model_dump()
        assert data["battery_pct"] is None

    # --- Invalid flight_phase ---

    def test_rejects_invalid_flight_phase(self) -> None:
        with pytest.raises(ValidationError, match="flight_phase"):
            _valid_payload(flight_phase="flying")

    # --- Serialization roundtrip ---

    def test_serialization_roundtrip(self) -> None:
        p = _valid_payload()
        restored = TelemetryPayload.model_validate_json(p.model_dump_json())
        assert restored == p


# ---------------------------------------------------------------------------
# BalloonConfig validation
# ---------------------------------------------------------------------------

class TestBalloonConfig:
    def test_valid_config_accepted(self, sample_balloon_config: BalloonConfig) -> None:
        assert sample_balloon_config.balloon_id == "B-001"

    def test_rejects_empty_balloon_id(self) -> None:
        with pytest.raises(ValidationError):
            BalloonConfig(
                balloon_id="",
                name="Test",
                envelope_type="Cameron",
                max_passengers=4,
                propane_capacity_kg=80.0,
                launch_site="Amboise",
                pilot_name="Test Pilot",
            )

    def test_rejects_empty_name(self) -> None:
        with pytest.raises(ValidationError):
            BalloonConfig(
                balloon_id="B-999",
                name="",
                envelope_type="Cameron",
                max_passengers=4,
                propane_capacity_kg=80.0,
                launch_site="Amboise",
                pilot_name="Test Pilot",
            )

    def test_rejects_invalid_launch_site(self) -> None:
        with pytest.raises(ValidationError, match="launch_site"):
            BalloonConfig(
                balloon_id="B-999",
                name="Test",
                envelope_type="Cameron",
                max_passengers=4,
                propane_capacity_kg=80.0,
                launch_site="Paris",
                pilot_name="Test Pilot",
            )

    def test_rejects_zero_passengers(self) -> None:
        with pytest.raises(ValidationError):
            BalloonConfig(
                balloon_id="B-999",
                name="Test",
                envelope_type="Cameron",
                max_passengers=0,
                propane_capacity_kg=80.0,
                launch_site="Amboise",
                pilot_name="Test Pilot",
            )

    def test_rejects_zero_propane_capacity(self) -> None:
        with pytest.raises(ValidationError):
            BalloonConfig(
                balloon_id="B-999",
                name="Test",
                envelope_type="Cameron",
                max_passengers=4,
                propane_capacity_kg=0.0,
                launch_site="Amboise",
                pilot_name="Test Pilot",
            )


# ---------------------------------------------------------------------------
# WindLayer validation
# ---------------------------------------------------------------------------

class TestWindLayer:
    def test_valid_layer_accepted(self) -> None:
        wl = WindLayer(
            altitude_min_m=0,
            altitude_max_m=200,
            base_speed_kmh=10.0,
            base_direction_deg=180.0,
            gust_intensity=0.2,
        )
        assert wl.altitude_max_m == 200

    def test_rejects_inverted_altitude_range(self) -> None:
        with pytest.raises(ValidationError, match="altitude_max_m must be greater"):
            WindLayer(
                altitude_min_m=500,
                altitude_max_m=200,
                base_speed_kmh=10.0,
                base_direction_deg=180.0,
                gust_intensity=0.2,
            )

    def test_rejects_negative_speed(self) -> None:
        with pytest.raises(ValidationError):
            WindLayer(
                altitude_min_m=0,
                altitude_max_m=200,
                base_speed_kmh=-5.0,
                base_direction_deg=180.0,
                gust_intensity=0.2,
            )


# ---------------------------------------------------------------------------
# Hypothesis property-based tests
# ---------------------------------------------------------------------------

# Loire-valley-safe float strategies
_loire_lat = st.floats(min_value=LOIRE_LAT_MIN, max_value=LOIRE_LAT_MAX, allow_nan=False)
_loire_lon = st.floats(min_value=LOIRE_LON_MIN, max_value=LOIRE_LON_MAX, allow_nan=False)
_altitude = st.floats(min_value=0.0, max_value=1500.0, allow_nan=False)
_heading = st.floats(min_value=0.0, max_value=359.99, allow_nan=False)
_speed = st.floats(min_value=0.0, max_value=100.0, allow_nan=False)
_propane = st.floats(min_value=0.1, max_value=100.0, allow_nan=False)
_wind_speed = st.floats(min_value=0.0, max_value=60.0, allow_nan=False)
_temperature = st.floats(min_value=-40.0, max_value=50.0, allow_nan=False)
_active_phase = st.sampled_from(["preflight", "ascending", "cruising", "descending"])


class TestTelemetryPayloadHypothesis:
    """Property-based tests for TelemetryPayload serialization and validation."""

    @given(
        latitude=_loire_lat,
        longitude=_loire_lon,
        altitude_m=_altitude,
        heading_deg=_heading,
        speed_kmh=_speed,
        propane_level_pct=_propane,
        wind_speed_kmh=_wind_speed,
        wind_direction_deg=_heading,
        temperature_c=_temperature,
        flight_phase=_active_phase,
    )
    @hyp_settings(max_examples=50)
    def test_serialization_roundtrip(
        self,
        latitude: float,
        longitude: float,
        altitude_m: float,
        heading_deg: float,
        speed_kmh: float,
        propane_level_pct: float,
        wind_speed_kmh: float,
        wind_direction_deg: float,
        temperature_c: float,
        flight_phase: str,
    ) -> None:
        """Any valid TelemetryPayload survives JSON serialization roundtrip."""
        # Skip cross-field conflicts
        if flight_phase == "preflight" and altitude_m > 0:
            assume(propane_level_pct > 0)

        record = TelemetryPayload(
            balloon_id="B-001",
            timestamp=datetime(2026, 3, 5, 8, 0, 0, tzinfo=timezone.utc),
            latitude=latitude,
            longitude=longitude,
            altitude_m=altitude_m,
            heading_deg=heading_deg,
            speed_kmh=speed_kmh,
            wind_speed_kmh=wind_speed_kmh,
            wind_direction_deg=wind_direction_deg,
            temperature_c=temperature_c,
            propane_level_pct=propane_level_pct,
            passenger_count=4,
            flight_phase=flight_phase,
            pilot_name="Jean-Pierre Blanchard",
        )
        restored = TelemetryPayload.model_validate_json(record.model_dump_json())
        assert restored == record

    @given(
        latitude=st.floats(allow_nan=False, allow_infinity=False),
        longitude=st.floats(allow_nan=False, allow_infinity=False),
    )
    @hyp_settings(max_examples=50)
    def test_rejects_arbitrary_coords_outside_loire(
        self, latitude: float, longitude: float
    ) -> None:
        """Coordinates outside Loire Valley bounds are rejected."""
        outside_loire = (
            latitude < LOIRE_LAT_MIN
            or latitude > LOIRE_LAT_MAX
            or longitude < LOIRE_LON_MIN
            or longitude > LOIRE_LON_MAX
        )
        # Also reject out-of-range for the base field validators
        outside_field = latitude < -90 or latitude > 90 or longitude < -180 or longitude > 180
        if outside_loire or outside_field:
            with pytest.raises(ValidationError):
                TelemetryPayload(
                    balloon_id="B-001",
                    timestamp=datetime(2026, 3, 5, 8, 0, 0, tzinfo=timezone.utc),
                    latitude=latitude,
                    longitude=longitude,
                    altitude_m=300.0,
                    heading_deg=180.0,
                    speed_kmh=10.0,
                    wind_speed_kmh=12.0,
                    wind_direction_deg=200.0,
                    temperature_c=15.0,
                    propane_level_pct=80.0,
                    passenger_count=4,
                    flight_phase="cruising",
                    pilot_name="Test Pilot",
                )

    @given(propane=st.floats(min_value=0.0, max_value=0.0, allow_nan=False))
    @hyp_settings(max_examples=5)
    def test_propane_zero_must_be_landed(self, propane: float) -> None:
        """Propane=0 requires landed phase."""
        with pytest.raises(ValidationError, match="must be 'landed'"):
            TelemetryPayload(
                balloon_id="B-001",
                timestamp=datetime(2026, 3, 5, 8, 0, 0, tzinfo=timezone.utc),
                latitude=47.3,
                longitude=1.0,
                altitude_m=300.0,
                heading_deg=180.0,
                speed_kmh=10.0,
                wind_speed_kmh=12.0,
                wind_direction_deg=200.0,
                temperature_c=15.0,
                propane_level_pct=propane,
                passenger_count=4,
                flight_phase="cruising",
                pilot_name="Test Pilot",
            )


class TestWindLayerHypothesis:
    """Property-based tests for WindLayer model."""

    @given(
        alt_min=st.floats(min_value=0.0, max_value=5000.0, allow_nan=False),
        alt_span=st.floats(min_value=1.0, max_value=5000.0, allow_nan=False),
        speed=st.floats(min_value=0.0, max_value=200.0, allow_nan=False),
        direction=st.floats(min_value=0.0, max_value=359.99, allow_nan=False),
        gust=st.floats(min_value=0.0, max_value=1.0, allow_nan=False),
    )
    @hyp_settings(max_examples=50)
    def test_valid_wind_layers_roundtrip(
        self, alt_min: float, alt_span: float, speed: float, direction: float, gust: float
    ) -> None:
        """Any valid WindLayer survives JSON roundtrip."""
        wl = WindLayer(
            altitude_min_m=alt_min,
            altitude_max_m=alt_min + alt_span,
            base_speed_kmh=speed,
            base_direction_deg=direction,
            gust_intensity=gust,
        )
        restored = WindLayer.model_validate_json(wl.model_dump_json())
        assert restored == wl
