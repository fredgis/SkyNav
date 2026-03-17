# Data Model: Eventhouse KQL Data Platform

**Feature**: 002-eventhouse-kql  
**Date**: 2025-07-17

## Entities

### balloon_telemetry (KQL Table)

The primary telemetry ingestion table. Receives JSON records from the IoT simulator via Azure Event Hubs → Eventstream. Column names and types align exactly with the Python `TelemetryPayload` Pydantic model (Constitution Principle III).

| Column | KQL Type | JSON Type | Constraints | Description |
|--------|----------|-----------|-------------|-------------|
| `balloon_id` | `string` | string | Non-empty | Unique fleet identifier (e.g., "B-001") |
| `timestamp` | `datetime` | string (ISO 8601) | UTC | Telemetry capture time |
| `latitude` | `real` | number | -90 ≤ v ≤ 90 | GPS latitude in decimal degrees |
| `longitude` | `real` | number | -180 ≤ v ≤ 180 | GPS longitude in decimal degrees |
| `altitude_m` | `real` | number | ≥ 0 | Altitude in meters above sea level |
| `heading_deg` | `real` | number | 0 ≤ v < 360 | Compass heading in degrees |
| `speed_kmh` | `real` | number | ≥ 0 | Ground speed in km/h |
| `wind_speed_kmh` | `real` | number | ≥ 0 | Wind speed at current altitude |
| `wind_direction_deg` | `real` | number | 0 ≤ v < 360 | Wind direction at current altitude |
| `temperature_c` | `real` | number | — | Ambient temperature in Celsius |
| `propane_level_pct` | `real` | number | 0 ≤ v ≤ 100 | Remaining propane as percentage |
| `passenger_count` | `int` | integer | ≥ 0 | Current passenger count |
| `flight_phase` | `string` | string | enum: preflight, ascending, cruising, descending, landed | Current flight lifecycle state |
| `pilot_name` | `string` | string | Non-empty | Assigned pilot display name |

**Ingestion**: Azure Event Hubs → Fabric Eventstream → JSON mapping `TelemetryMapping`  
**Partition key**: `balloon_id` (set at Event Hub producer)  
**Retention**: 90 days soft-delete, 7-day hot cache  
**Expected volume**: ~720 records/hour/balloon × 20 balloons = ~14,400 records/hour

---

### weather_observations (KQL Table)

Regional weather data from external sources (MCP server geospatial tools or manual ingestion). Used for correlation analysis with balloon telemetry. Populated externally — Eventstream pipeline for weather data is out of scope for this feature, but the schema and correlation queries are in scope.

| Column | KQL Type | JSON Type | Constraints | Description |
|--------|----------|-----------|-------------|-------------|
| `observation_id` | `string` | string | Non-empty, unique | Unique observation identifier |
| `timestamp` | `datetime` | string (ISO 8601) | UTC | Observation capture time |
| `latitude` | `real` | number | -90 ≤ v ≤ 90 | Weather station/observation latitude |
| `longitude` | `real` | number | -180 ≤ v ≤ 180 | Weather station/observation longitude |
| `ambient_temperature_c` | `real` | number | — | Ambient temperature in Celsius |
| `humidity_pct` | `real` | number | 0 ≤ v ≤ 100 | Relative humidity as percentage |
| `atmospheric_pressure_mb` | `real` | number | > 0 | Atmospheric pressure in millibars |
| `wind_speed_kmh` | `real` | number | ≥ 0 | Wind speed in km/h |
| `wind_direction_deg` | `real` | number | 0 ≤ v < 360 | Wind direction in degrees |

**Ingestion**: External (MCP server, manual, future Eventstream)  
**Retention**: 60 days soft-delete, 7-day hot cache  
**Correlation**: Joined with `balloon_telemetry` on 10-minute time bins + 15 km geographic proximity

---

### flight_alerts (KQL Table)

System-generated safety alerts written by KQL alert queries when balloon metrics exceed defined thresholds. Downstream consumers include the React dashboard alert panel and the CopilotKit AI agent.

| Column | KQL Type | JSON Type | Constraints | Description |
|--------|----------|-----------|-------------|-------------|
| `alert_id` | `string` | string | Non-empty, unique | Unique alert identifier (GUID) |
| `balloon_id` | `string` | string | Non-empty | References balloon fleet identifier |
| `timestamp` | `datetime` | string (ISO 8601) | UTC | Alert generation time |
| `alert_type` | `string` | string | enum: low_propane, high_altitude, high_wind, abnormal_temperature | Category of safety alert |
| `severity` | `string` | string | enum: info, warning, critical | Alert severity level |
| `message` | `string` | string | Non-empty | Human-readable alert description |
| `triggering_metric_value` | `real` | number | — | The metric value that triggered the alert |

**Ingestion**: Written by KQL alert generation queries (`.set-or-append`)  
**Retention**: 30 days soft-delete, 7-day hot cache  
**Duplicate suppression**: Same alert_type + balloon_id within 10-minute window produces only one alert

---

### telemetry_dead_letter (KQL Table — operational)

Captures malformed JSON records that fail ingestion parsing. Not part of the analytical data model but required for operational observability.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `raw_payload` | `string` | — | Original JSON string that failed parsing |
| `error_message` | `string` | — | Ingestion error description |
| `ingestion_timestamp` | `datetime` | UTC | When the failure was recorded |

**Ingestion**: Eventstream error routing  
**Retention**: 7 days soft-delete, 7-day hot cache

---

### Alert Thresholds (Constants)

These thresholds define when alert queries generate `flight_alerts` records.

| Threshold | Condition | Alert Type | Default Severity |
|-----------|-----------|------------|-----------------|
| Low propane | `propane_level_pct < 15` | `low_propane` | warning |
| Critical propane | `propane_level_pct < 5` | `low_propane` | critical |
| High altitude | `altitude_m > 1500` | `high_altitude` | warning |
| High wind | `wind_speed_kmh > 30` | `high_wind` | warning |
| Low temperature | `temperature_c < -10` | `abnormal_temperature` | warning |
| High temperature | `temperature_c > 45` | `abnormal_temperature` | warning |

---

### FlightPhase (Enum — cross-layer)

Shared across Python, KQL, TypeScript, and Fabric IQ layers.

| Value | Description |
|-------|-------------|
| `preflight` | Pre-launch preparation |
| `ascending` | Active ascent after launch |
| `cruising` | Stable flight at target altitude |
| `descending` | Controlled descent |
| `landed` | On ground, flight complete |

---

### AlertType (Enum — cross-layer)

| Value | Description |
|-------|-------------|
| `low_propane` | Propane below safe operating level |
| `high_altitude` | Altitude above safe ceiling |
| `high_wind` | Wind speed above operational limit |
| `abnormal_temperature` | Temperature outside safe range |

---

### Severity (Enum — cross-layer)

| Value | Description |
|-------|-------------|
| `info` | Informational — no action required |
| `warning` | Attention needed — monitor closely |
| `critical` | Immediate action required |

## Relationships

```
IoT Simulator (Python)
  └── emits ──▶ Azure Event Hubs (partitioned by balloon_id)
                  └── streams via ──▶ Fabric Eventstream
                                        ├── ──▶ balloon_telemetry (success)
                                        └── ──▶ telemetry_dead_letter (failure)

balloon_telemetry
  ├── queried by ──▶ Fleet Position Query (arg_max)
  ├── queried by ──▶ Time-Series Aggregation Query (bin 5m)
  ├── queried by ──▶ Anomaly Detection Query (series_decompose_anomalies)
  ├── queried by ──▶ Alert Generation Query → writes to flight_alerts
  └── joined with ──▶ weather_observations (10m time bin + 15km proximity)

flight_alerts
  ├── consumed by ──▶ React Dashboard (alert panel)
  └── consumed by ──▶ CopilotKit AI Agent (proactive recommendations)

weather_observations
  └── populated by ──▶ MCP Server geospatial tools (external, out of scope)
```

## Cross-Layer Data Contract Alignment

Per Constitution Principle III, the following must stay in sync:

| Layer | Entity | Implementation |
|-------|--------|----------------|
| **Python** | `TelemetryPayload` | Pydantic v2 BaseModel (`src/simulator/models.py`) |
| **KQL** | `balloon_telemetry` | Eventhouse table columns (`src/eventhouse/tables.kql`) |
| **TypeScript** | Telemetry schema | Zod schema + TypeScript interface (MCP server) |
| **React** | Telemetry display | TypeScript interface (frontend components) |
| **Fabric IQ** | Balloon entity | Ontology property definitions |

**Change policy**: Any modification to the telemetry schema MUST be propagated to all five layers in the same pull request.
