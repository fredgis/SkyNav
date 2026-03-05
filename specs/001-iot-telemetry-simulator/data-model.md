# Data Model: IoT Telemetry Simulator

**Feature**: 001-iot-telemetry-simulator  
**Date**: 2026-03-05

## Entities

### TelemetryPayload (frozen)

The core telemetry record emitted every 5 seconds per balloon. Fields align exactly with the Eventhouse `balloon_telemetry` table schema (Constitution Principle III).

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `balloon_id` | `str` | Non-empty | Unique fleet identifier (e.g., "B-001") |
| `timestamp` | `datetime` | UTC, ISO 8601 | Telemetry capture time |
| `latitude` | `float` | -90 ≤ v ≤ 90 | GPS latitude in decimal degrees |
| `longitude` | `float` | -180 ≤ v ≤ 180 | GPS longitude in decimal degrees |
| `altitude_m` | `float` | ≥ 0 | Altitude in meters above sea level |
| `heading_deg` | `float` | 0 ≤ v < 360 | Compass heading in degrees |
| `speed_kmh` | `float` | ≥ 0 | Ground speed in km/h |
| `wind_speed_kmh` | `float` | ≥ 0 | Wind speed at current altitude |
| `wind_direction_deg` | `float` | 0 ≤ v < 360 | Wind direction at current altitude |
| `temperature_c` | `float` | — | Ambient temperature in Celsius |
| `propane_level_pct` | `float` | 0 ≤ v ≤ 100 | Remaining propane as percentage |
| `passenger_count` | `int` | ≥ 0 | Current passenger count |
| `flight_phase` | `str` | enum: preflight, ascending, cruising, descending, landed | Current flight lifecycle state |
| `pilot_name` | `str` | Non-empty | Assigned pilot display name |

**Pydantic config**: `ConfigDict(frozen=True)` — immutable after creation.

**Cross-field validations**:
- If `flight_phase` is `"landed"`, then `altitude_m` must be 0.
- If `propane_level_pct` is 0, then `flight_phase` must be `"landed"`.
- `latitude` must be within 47.0–47.5 and `longitude` within 0.5–1.5 (Loire Valley bounds).

---

### BalloonConfig (frozen)

Static configuration for a single balloon in the fleet. Loaded from YAML.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `balloon_id` | `str` | Non-empty, unique | Fleet identifier |
| `name` | `str` | Non-empty | French display name (e.g., "Le Roi Soleil") |
| `envelope_type` | `str` | Non-empty | Envelope model/type |
| `max_passengers` | `int` | ≥ 1 | Maximum passenger capacity |
| `propane_capacity_kg` | `float` | > 0 | Total propane tank capacity in kg |
| `launch_site` | `str` | enum: Amboise, Chenonceau, Chaumont-sur-Loire | Departure location |
| `pilot_name` | `str` | Non-empty | Assigned pilot name |

---

### FlightState (mutable)

Runtime state for a balloon during simulation. Updated every tick.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `balloon_id` | `str` | Non-empty | References `BalloonConfig.balloon_id` |
| `phase` | `FlightPhase` | enum | Current phase in lifecycle |
| `latitude` | `float` | Loire Valley bounds | Current GPS latitude |
| `longitude` | `float` | Loire Valley bounds | Current GPS longitude |
| `altitude_m` | `float` | ≥ 0, ≤ 1500 | Current altitude |
| `heading_deg` | `float` | 0 ≤ v < 360 | Current heading |
| `speed_kmh` | `float` | ≥ 0 | Current ground speed |
| `propane_level_pct` | `float` | 0 ≤ v ≤ 100 | Current propane level |
| `vertical_speed_mps` | `float` | — | Current vertical speed (positive = ascending) |
| `elapsed_s` | `float` | ≥ 0 | Time since phase start |
| `waypoint_index` | `int` | ≥ 0 | Current trajectory waypoint index |

---

### WindLayer (frozen)

Wind conditions at a specific altitude band.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `altitude_min_m` | `float` | ≥ 0 | Lower altitude bound |
| `altitude_max_m` | `float` | > altitude_min_m | Upper altitude bound |
| `base_speed_kmh` | `float` | ≥ 0 | Base wind speed |
| `base_direction_deg` | `float` | 0 ≤ v < 360 | Base wind direction |
| `gust_intensity` | `float` | 0 ≤ v ≤ 1 | Gust variation factor |

---

### FlightPhase (enum)

```python
class FlightPhase(str, Enum):
    PREFLIGHT = "preflight"
    ASCENDING = "ascending"
    CRUISING = "cruising"
    DESCENDING = "descending"
    LANDED = "landed"
```

---

### LaunchSite (frozen)

Predefined launch locations with real coordinates.

| Field | Type | Description |
|-------|------|-------------|
| `name` | `str` | Site name |
| `latitude` | `float` | GPS latitude |
| `longitude` | `float` | GPS longitude |

**Instances**:
- Amboise: lat 47.413, lon 0.985
- Chenonceau: lat 47.325, lon 1.070
- Chaumont-sur-Loire: lat 47.479, lon 1.182

---

### FleetConfig (frozen)

Top-level configuration loaded from YAML and environment variables.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `balloons` | `list[BalloonConfig]` | ≥ 1 entry | Fleet balloon definitions |
| `emit_interval_s` | `float` | > 0, default 5.0 | Telemetry emission interval in seconds |
| `scenario` | `str` | enum: normal, strong_wind, emergency; default "normal" | Selected flight scenario |
| `event_hub_connection_string` | `SecretStr \| None` | — | Azure Event Hub connection string (None = console mode) |
| `event_hub_name` | `str \| None` | — | Event Hub entity name |

---

### ScenarioConfig (frozen)

Preset environmental conditions per scenario.

| Field | Type | Description |
|-------|------|-------------|
| `name` | `str` | Scenario identifier |
| `wind_layers` | `list[WindLayer]` | Wind bands for this scenario |
| `max_wind_speed_kmh` | `float` | Maximum wind speed allowed |
| `propane_burn_multiplier` | `float` | Multiplier for propane consumption (1.0 = normal) |
| `emergency_propane_drop` | `bool` | Whether to simulate sudden propane loss |
| `cruise_altitude_range` | `tuple[float, float]` | Target cruising altitude range (min, max) in meters |

## Relationships

```
FleetConfig
  ├── 1..N BalloonConfig
  │         └── 1 LaunchSite
  └── 1 ScenarioConfig
            └── 1..4 WindLayer

BalloonConfig ──creates──▶ FlightState (runtime, 1:1)
FlightState ──emits──▶ TelemetryPayload (every 5s)
TelemetryPayload ──sent via──▶ Publisher (EventHub or Console)
```

## State Transitions

```
                ┌─────────────┐
                │  preflight  │
                └──────┬──────┘
                       │ warmup complete (30–60s)
                       ▼
                ┌─────────────┐
                │  ascending  │
                └──────┬──────┘
                       │ target altitude reached
                       ▼
                ┌─────────────┐
         ┌──────│  cruising   │
         │      └──────┬──────┘
         │             │ cruise duration elapsed OR propane < 20%
         │             ▼
         │      ┌─────────────┐
         │      │ descending  │◀── emergency (propane < 20% from any state)
         │      └──────┬──────┘
         │             │ altitude = 0
         │             ▼
         │      ┌─────────────┐
         └─────▶│   landed    │
                └─────────────┘
```
