"""Core data models for the SkyNav IoT telemetry simulator.

All frozen models use ConfigDict(frozen=True) for immutability.
Field names align with the Eventhouse balloon_telemetry table schema.
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, model_validator


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class FlightPhase(str, Enum):
    """Flight lifecycle states."""

    PREFLIGHT = "preflight"
    ASCENDING = "ascending"
    CRUISING = "cruising"
    DESCENDING = "descending"
    LANDED = "landed"


# ---------------------------------------------------------------------------
# Frozen value objects
# ---------------------------------------------------------------------------

class LaunchSite(BaseModel):
    """Predefined launch location with real Loire Valley coordinates."""

    model_config = ConfigDict(frozen=True)

    name: str = Field(min_length=1, description="Site name")
    latitude: float = Field(ge=-90, le=90, description="GPS latitude")
    longitude: float = Field(ge=-180, le=180, description="GPS longitude")


# Canonical launch sites
AMBOISE = LaunchSite(name="Amboise", latitude=47.413, longitude=0.985)
CHENONCEAU = LaunchSite(name="Chenonceau", latitude=47.325, longitude=1.070)
CHAUMONT = LaunchSite(name="Chaumont-sur-Loire", latitude=47.479, longitude=1.182)

LAUNCH_SITES: dict[str, LaunchSite] = {
    "Amboise": AMBOISE,
    "Chenonceau": CHENONCEAU,
    "Chaumont-sur-Loire": CHAUMONT,
}


class WindLayer(BaseModel):
    """Wind conditions at a specific altitude band."""

    model_config = ConfigDict(frozen=True)

    altitude_min_m: float = Field(ge=0, description="Lower altitude bound")
    altitude_max_m: float = Field(gt=0, description="Upper altitude bound")
    base_speed_kmh: float = Field(ge=0, description="Base wind speed")
    base_direction_deg: float = Field(ge=0, lt=360, description="Base wind direction")
    gust_intensity: float = Field(ge=0, le=1, description="Gust variation factor")

    @model_validator(mode="after")
    def _validate_altitude_range(self) -> "WindLayer":
        if self.altitude_max_m <= self.altitude_min_m:
            raise ValueError("altitude_max_m must be greater than altitude_min_m")
        return self


class BalloonConfig(BaseModel):
    """Static configuration for a single balloon in the fleet."""

    model_config = ConfigDict(frozen=True)

    balloon_id: str = Field(min_length=1, description="Fleet identifier")
    name: str = Field(min_length=1, description="French display name")
    envelope_type: str = Field(min_length=1, description="Envelope model/type")
    max_passengers: int = Field(ge=1, description="Maximum passenger capacity")
    propane_capacity_kg: float = Field(gt=0, description="Total propane tank capacity in kg")
    launch_site: str = Field(description="Departure location")
    pilot_name: str = Field(min_length=1, description="Assigned pilot name")

    @model_validator(mode="after")
    def _validate_launch_site(self) -> "BalloonConfig":
        if self.launch_site not in LAUNCH_SITES:
            raise ValueError(
                f"launch_site must be one of {list(LAUNCH_SITES.keys())}, got '{self.launch_site}'"
            )
        return self


# ---------------------------------------------------------------------------
# Loire Valley operational bounds
# ---------------------------------------------------------------------------

LOIRE_LAT_MIN = 47.0
LOIRE_LAT_MAX = 47.5
LOIRE_LON_MIN = 0.5
LOIRE_LON_MAX = 1.5


class TelemetryPayload(BaseModel):
    """Telemetry record emitted every 5 seconds per balloon.

    Field names match the Eventhouse balloon_telemetry table schema exactly.
    """

    model_config = ConfigDict(frozen=True)

    balloon_id: str = Field(min_length=1, description="Unique fleet identifier")
    timestamp: datetime = Field(description="UTC telemetry capture time")
    latitude: float = Field(ge=-90, le=90, description="GPS latitude in decimal degrees")
    longitude: float = Field(ge=-180, le=180, description="GPS longitude in decimal degrees")
    altitude_m: float = Field(ge=0, description="Altitude in meters above sea level")
    heading_deg: float = Field(ge=0, lt=360, description="Compass heading in degrees")
    speed_kmh: float = Field(ge=0, description="Ground speed in km/h")
    wind_speed_kmh: float = Field(ge=0, description="Wind speed at current altitude")
    wind_direction_deg: float = Field(ge=0, lt=360, description="Wind direction at current altitude")
    temperature_c: float = Field(description="Ambient temperature in Celsius")
    propane_level_pct: float = Field(ge=0, le=100, description="Remaining propane as percentage")
    passenger_count: int = Field(ge=0, description="Current passenger count")
    flight_phase: str = Field(description="Current flight lifecycle state")
    pilot_name: str = Field(min_length=1, description="Assigned pilot display name")
    battery_pct: float | None = Field(
        default=None,
        ge=0.0,
        le=100.0,
        description="Onboard battery percentage (0-100). None if sensor not equipped.",
    )

    @model_validator(mode="after")
    def _validate_flight_phase_enum(self) -> "TelemetryPayload":
        valid = {p.value for p in FlightPhase}
        if self.flight_phase not in valid:
            raise ValueError(f"flight_phase must be one of {valid}, got '{self.flight_phase}'")
        return self

    @model_validator(mode="after")
    def _validate_landed_altitude(self) -> "TelemetryPayload":
        if self.flight_phase == FlightPhase.LANDED.value and self.altitude_m != 0:
            raise ValueError("altitude_m must be 0 when flight_phase is 'landed'")
        return self

    @model_validator(mode="after")
    def _validate_propane_zero_landed(self) -> "TelemetryPayload":
        if self.propane_level_pct == 0 and self.flight_phase != FlightPhase.LANDED.value:
            raise ValueError("flight_phase must be 'landed' when propane_level_pct is 0")
        return self

    @model_validator(mode="after")
    def _validate_loire_bounds(self) -> "TelemetryPayload":
        if not (LOIRE_LAT_MIN <= self.latitude <= LOIRE_LAT_MAX):
            raise ValueError(
                f"latitude must be within Loire Valley bounds [{LOIRE_LAT_MIN}, {LOIRE_LAT_MAX}], got {self.latitude}"
            )
        if not (LOIRE_LON_MIN <= self.longitude <= LOIRE_LON_MAX):
            raise ValueError(
                f"longitude must be within Loire Valley bounds [{LOIRE_LON_MIN}, {LOIRE_LON_MAX}], got {self.longitude}"
            )
        return self


# ---------------------------------------------------------------------------
# Mutable runtime state
# ---------------------------------------------------------------------------

class FlightState(BaseModel):
    """Mutable runtime state for a balloon during simulation."""

    balloon_id: str = Field(min_length=1, description="References BalloonConfig.balloon_id")
    phase: FlightPhase = Field(default=FlightPhase.PREFLIGHT, description="Current phase")
    latitude: float = Field(ge=LOIRE_LAT_MIN, le=LOIRE_LAT_MAX, description="Current GPS latitude")
    longitude: float = Field(ge=LOIRE_LON_MIN, le=LOIRE_LON_MAX, description="Current GPS longitude")
    altitude_m: float = Field(ge=0, le=1500, description="Current altitude")
    heading_deg: float = Field(ge=0, lt=360, description="Current heading")
    speed_kmh: float = Field(ge=0, description="Current ground speed")
    propane_level_pct: float = Field(ge=0, le=100, description="Current propane level")
    vertical_speed_mps: float = Field(default=0.0, description="Vertical speed (positive=ascending)")
    elapsed_s: float = Field(ge=0, default=0.0, description="Time since phase start")
    waypoint_index: int = Field(ge=0, default=0, description="Current trajectory waypoint index")
    battery_pct: float | None = Field(
        default=None,
        le=100.0,
        description="Onboard battery percentage (0-100). None if sensor not equipped.",
    )
    launch_delay_s: float = Field(ge=0, default=0.0, description="Seconds to wait before starting preflight warmup")
    cruise_duration_s: float = Field(gt=0, default=600.0, description="Duration of cruise phase in seconds")
    global_elapsed_s: float = Field(ge=0, default=0.0, description="Total elapsed time since simulation start")


# ---------------------------------------------------------------------------
# Configuration models
# ---------------------------------------------------------------------------

class ScenarioConfig(BaseModel):
    """Preset environmental conditions per flight scenario."""

    model_config = ConfigDict(frozen=True)

    name: str = Field(min_length=1, description="Scenario identifier")
    wind_layers: list[WindLayer] = Field(description="Wind bands for this scenario")
    max_wind_speed_kmh: float = Field(ge=0, description="Maximum wind speed allowed")
    propane_burn_multiplier: float = Field(gt=0, description="Multiplier for propane consumption")
    emergency_propane_drop: bool = Field(default=False, description="Simulate sudden propane loss")
    cruise_altitude_range: tuple[float, float] = Field(description="Target cruising altitude range (min, max)")


class FleetConfig(BaseModel):
    """Top-level configuration loaded from YAML and environment variables."""

    model_config = ConfigDict(frozen=True)

    balloons: list[BalloonConfig] = Field(min_length=1, description="Fleet balloon definitions")
    emit_interval_s: float = Field(gt=0, default=5.0, description="Telemetry emission interval")
    scenario: str = Field(default="normal", description="Selected flight scenario")
    event_hub_connection_string: str | None = Field(default=None, description="Event Hub connection string")
    event_hub_namespace: str | None = Field(default=None, description="Event Hub FQDN for Entra ID auth")
    event_hub_name: str | None = Field(default=None, description="Event Hub entity name")
