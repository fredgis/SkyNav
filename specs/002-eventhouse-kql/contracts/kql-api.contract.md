# Contract: KQL API — Table Schemas, Ingestion Mappings, and Query Contracts

**Feature**: 002-eventhouse-kql  
**Date**: 2026-03-16  
**Consumers**: MCP server KQL query tools, React dashboard, CopilotKit AI agent, Fabric IQ ontology  
**Upstream dependency**: [001-iot-telemetry-simulator/contracts/telemetry-payload.md](../../001-iot-telemetry-simulator/contracts/telemetry-payload.md)

## Overview

This contract defines the KQL table schemas, ingestion mappings, retention policies, and query interfaces for the SkyNav Eventhouse data platform. All downstream consumers (MCP server queries, dashboard visualizations, AI agent analytics) depend on these exact column names, types, and semantics. Schema changes MUST be propagated to all consumer layers in the same pull request (Constitution Principle III).

---

## Table Schemas

### T1: balloon_telemetry

Primary telemetry ingestion table. 14 columns aligned 1:1 with Python `TelemetryPayload` Pydantic model.

```kql
.create table balloon_telemetry (
    balloon_id: string,
    timestamp: datetime,
    latitude: real,
    longitude: real,
    altitude_m: real,
    heading_deg: real,
    speed_kmh: real,
    wind_speed_kmh: real,
    wind_direction_deg: real,
    temperature_c: real,
    propane_level_pct: real,
    passenger_count: int,
    flight_phase: string,
    pilot_name: string
)
```

**Ingestion**: Event Hub → Eventstream → TelemetryMapping  
**Partition key**: `balloon_id` (set at Event Hub producer)  
**Retention**: 90-day soft-delete, 7-day hot cache  
**Volume**: ~14,400 records/hour (20 balloons × 5-second intervals)

### T2: weather_observations

Regional weather data from external sources. Populated by MCP server geospatial tools or manual ingestion.

```kql
.create table weather_observations (
    observation_id: string,
    timestamp: datetime,
    latitude: real,
    longitude: real,
    ambient_temperature_c: real,
    humidity_pct: real,
    atmospheric_pressure_mb: real,
    wind_speed_kmh: real,
    wind_direction_deg: real
)
```

**Ingestion**: External (MCP server, manual, future Eventstream)  
**Retention**: 60-day soft-delete, 7-day hot cache  
**Correlation**: Joined with `balloon_telemetry` on 10-minute time bins + 15 km proximity

### T3: flight_alerts

System-generated safety alerts from threshold breach detection.

```kql
.create table flight_alerts (
    alert_id: string,
    balloon_id: string,
    timestamp: datetime,
    alert_type: string,
    severity: string,
    message: string,
    triggering_metric_value: real
)
```

**Ingestion**: Written by alert generation query (Q4) via `.set-or-append`  
**Retention**: 30-day soft-delete, 7-day hot cache  
**Suppression**: Same `alert_type` + `balloon_id` within 10-minute window → one alert

### T4: telemetry_dead_letter (operational)

Captures malformed JSON records that fail ingestion parsing.

```kql
.create table telemetry_dead_letter (
    raw_payload: string,
    error_message: string,
    ingestion_timestamp: datetime
)
```

**Retention**: 7-day soft-delete, 7-day hot cache

---

## Ingestion Mapping

### TelemetryMapping (JSON → balloon_telemetry)

```kql
.create table balloon_telemetry ingestion json mapping "TelemetryMapping" '[
    {"column": "balloon_id",         "path": "$.balloon_id",         "datatype": "string"},
    {"column": "timestamp",          "path": "$.timestamp",          "datatype": "datetime"},
    {"column": "latitude",           "path": "$.latitude",           "datatype": "real"},
    {"column": "longitude",          "path": "$.longitude",          "datatype": "real"},
    {"column": "altitude_m",         "path": "$.altitude_m",         "datatype": "real"},
    {"column": "heading_deg",        "path": "$.heading_deg",        "datatype": "real"},
    {"column": "speed_kmh",          "path": "$.speed_kmh",          "datatype": "real"},
    {"column": "wind_speed_kmh",     "path": "$.wind_speed_kmh",     "datatype": "real"},
    {"column": "wind_direction_deg", "path": "$.wind_direction_deg", "datatype": "real"},
    {"column": "temperature_c",      "path": "$.temperature_c",      "datatype": "real"},
    {"column": "propane_level_pct",  "path": "$.propane_level_pct",  "datatype": "real"},
    {"column": "passenger_count",    "path": "$.passenger_count",    "datatype": "int"},
    {"column": "flight_phase",       "path": "$.flight_phase",       "datatype": "string"},
    {"column": "pilot_name",         "path": "$.pilot_name",         "datatype": "string"}
]'
```

### Field Alignment: Python → KQL

| KQL Column | Python Field | Python Type | KQL Type | Serialization |
|------------|-------------|-------------|----------|---------------|
| `balloon_id` | `balloon_id` | `str` | `string` | Direct |
| `timestamp` | `timestamp` | `datetime` | `datetime` | ISO 8601 via `model_dump_json()` |
| `latitude` | `latitude` | `float` | `real` | Direct |
| `longitude` | `longitude` | `float` | `real` | Direct |
| `altitude_m` | `altitude_m` | `float` | `real` | Direct |
| `heading_deg` | `heading_deg` | `float` | `real` | Direct |
| `speed_kmh` | `speed_kmh` | `float` | `real` | Direct |
| `wind_speed_kmh` | `wind_speed_kmh` | `float` | `real` | Direct |
| `wind_direction_deg` | `wind_direction_deg` | `float` | `real` | Direct |
| `temperature_c` | `temperature_c` | `float` | `real` | Direct |
| `propane_level_pct` | `propane_level_pct` | `float` | `real` | Direct |
| `passenger_count` | `passenger_count` | `int` | `int` | Direct |
| `flight_phase` | `flight_phase` | `str` (enum value) | `string` | `FlightPhase.value` |
| `pilot_name` | `pilot_name` | `str` | `string` | Direct |

---

## Retention and Caching Policies

```kql
// Retention
.alter-merge table balloon_telemetry policy retention softdelete = 90d recoverability = enabled
.alter-merge table weather_observations policy retention softdelete = 60d recoverability = enabled
.alter-merge table flight_alerts policy retention softdelete = 30d recoverability = enabled
.alter-merge table telemetry_dead_letter policy retention softdelete = 7d recoverability = enabled

// Caching
.alter table balloon_telemetry policy caching hot = 7d
.alter table weather_observations policy caching hot = 7d
.alter table flight_alerts policy caching hot = 7d
.alter table telemetry_dead_letter policy caching hot = 7d
```

---

## Enum Contracts (cross-layer)

### FlightPhase

| Value | Description |
|-------|-------------|
| `preflight` | Pre-launch preparation |
| `ascending` | Active ascent after launch |
| `cruising` | Stable flight at target altitude |
| `descending` | Controlled descent |
| `landed` | On ground, flight complete |

### AlertType

| Value | Trigger Condition | Default Severity |
|-------|-------------------|-----------------|
| `low_propane` | `propane_level_pct < 15` | warning |
| `low_propane` | `propane_level_pct < 5` | critical |
| `high_altitude` | `altitude_m > 1500` | warning |
| `high_wind` | `wind_speed_kmh > 30` | warning |
| `abnormal_temperature` | `temperature_c < -10 OR > 45` | warning |

### Severity

| Value | Meaning |
|-------|---------|
| `info` | Informational — no action required |
| `warning` | Attention needed — monitor closely |
| `critical` | Immediate action required |

---

## Query Contracts

### Q1: Fleet Position Tracking

**Input**: None (queries latest state)  
**Output schema**: One row per active balloon with latest position  
**Performance SLA**: < 2 seconds for ≤ 20 balloons (SC-009)

| Output Column | Type | Description |
|---------------|------|-------------|
| `balloon_id` | string | Fleet identifier |
| `timestamp` | datetime | Time of latest telemetry |
| `latitude` | real | Latest latitude |
| `longitude` | real | Latest longitude |
| `altitude_m` | real | Latest altitude |
| `speed_kmh` | real | Latest ground speed |
| `heading_deg` | real | Latest heading |
| `flight_phase` | string | Current flight state |
| `pilot_name` | string | Assigned pilot |
| `propane_level_pct` | real | Current propane level |
| `temperature_c` | real | Current temperature |

```kql
balloon_telemetry
| where timestamp > ago(24h)
| summarize arg_max(timestamp, *) by balloon_id
| project balloon_id, timestamp, latitude, longitude, altitude_m,
          speed_kmh, heading_deg, flight_phase, pilot_name,
          propane_level_pct, temperature_c
| order by balloon_id asc
```

### Q2: Time-Series Aggregation (5-minute bins)

**Input**: `datetime_start`, `datetime_end`, optional `balloon_id`  
**Output schema**: One row per 5-minute window per balloon  
**Performance SLA**: < 5 seconds for 1 hour, 10 balloons (SC-014)

| Output Column | Type | Description |
|---------------|------|-------------|
| `balloon_id` | string | Fleet identifier |
| `timestamp` | datetime | Start of 5-minute bin |
| `avg_altitude_m` | real | Mean altitude in window |
| `avg_temperature_c` | real | Mean temperature in window |
| `avg_speed_kmh` | real | Mean ground speed in window |
| `min_propane_pct` | real | Minimum propane level in window |
| `max_propane_pct` | real | Maximum propane level in window |
| `record_count` | long | Number of records in window |

```kql
balloon_telemetry
| where timestamp between (datetime_start .. datetime_end)
| summarize
    avg_altitude_m = avg(altitude_m),
    avg_temperature_c = avg(temperature_c),
    avg_speed_kmh = avg(speed_kmh),
    min_propane_pct = min(propane_level_pct),
    max_propane_pct = max(propane_level_pct),
    record_count = count()
  by balloon_id, bin(timestamp, 5m)
| order by balloon_id asc, timestamp asc
```

### Q3: Anomaly Detection (altitude + temperature)

**Input**: Time range (recommend ≥ 4 hours for stable baseline)  
**Output schema**: Flagged anomalous data points with scores  
**Performance SLA**: < 5 seconds for 4 hours, 10 balloons (SC-014)  
**Minimum data**: 10+ data points per balloon for reliable results

| Output Column | Type | Description |
|---------------|------|-------------|
| `balloon_id` | string | Fleet identifier |
| `timestamp` | datetime | Time of anomalous reading |
| `actual_altitude` | real | Measured altitude |
| `expected_altitude` | real | Baseline altitude |
| `altitude_anomaly_score` | real | Deviation score |
| `actual_temperature` | real | Measured temperature |
| `expected_temperature` | real | Baseline temperature |
| `temperature_anomaly_score` | real | Deviation score |
| `severity` | string | "warning" or "critical" (score > 2.5) |

```kql
balloon_telemetry
| where timestamp > ago(4h)
| make-series
    altitude_series = avg(altitude_m),
    temperature_series = avg(temperature_c)
  on timestamp from ago(4h) to now() step 5m
  by balloon_id
| extend
    (alt_baseline, alt_seasonal, alt_residual, alt_score, alt_anomaly) =
        series_decompose_anomalies(altitude_series, 2, 10, "linear"),
    (temp_baseline, temp_seasonal, temp_residual, temp_score, temp_anomaly) =
        series_decompose_anomalies(temperature_series, 2, 10, "linear")
| mv-expand
    timestamp to typeof(datetime),
    altitude_series to typeof(real),
    temperature_series to typeof(real),
    alt_baseline to typeof(real),
    alt_score to typeof(real),
    alt_anomaly to typeof(int),
    temp_baseline to typeof(real),
    temp_score to typeof(real),
    temp_anomaly to typeof(int)
| where alt_anomaly == 1 or temp_anomaly == 1
| project
    balloon_id, timestamp,
    actual_altitude = altitude_series,
    expected_altitude = alt_baseline,
    altitude_anomaly_score = alt_score,
    actual_temperature = temperature_series,
    expected_temperature = temp_baseline,
    temperature_anomaly_score = temp_score,
    severity = case(
        alt_anomaly == 1 and abs(alt_score) > 2.5, "critical",
        temp_anomaly == 1 and abs(temp_score) > 2.5, "critical",
        "warning"
    )
| order by timestamp desc
```

### Q4: Alert Generation with Duplicate Suppression

**Input**: Lookback window (default 1 hour)  
**Output schema**: Deduplicated alert records for `flight_alerts` table  
**Suppression**: Same `balloon_id` + `alert_type` within 10-minute bin → one alert  
**Write mechanism**: `.set-or-append flight_alerts <| <query>`

| Output Column | Type | Description |
|---------------|------|-------------|
| `alert_id` | string | GUID (generated via `new_guid()`) |
| `balloon_id` | string | Fleet identifier |
| `timestamp` | datetime | First occurrence in suppression window |
| `alert_type` | string | AlertType enum value |
| `severity` | string | Severity enum value |
| `message` | string | Human-readable description |
| `triggering_metric_value` | real | The value that triggered the alert |

```kql
let SuppressWindow = 10m;
let LookbackWindow = 1h;
let RawAlerts =
    balloon_telemetry
    | where timestamp > ago(LookbackWindow)
    | where propane_level_pct < 15
        or altitude_m > 1500
        or wind_speed_kmh > 30
        or temperature_c < -10
        or temperature_c > 45
    | extend
        alert_type = case(
            propane_level_pct < 15, "low_propane",
            altitude_m > 1500, "high_altitude",
            wind_speed_kmh > 30, "high_wind",
            temperature_c < -10 or temperature_c > 45, "abnormal_temperature",
            "unknown"
        ),
        severity = case(
            propane_level_pct < 5, "critical",
            propane_level_pct < 15, "warning",
            altitude_m > 1500, "warning",
            wind_speed_kmh > 30, "warning",
            "warning"
        ),
        triggering_value = case(
            propane_level_pct < 15, propane_level_pct,
            altitude_m > 1500, altitude_m,
            wind_speed_kmh > 30, wind_speed_kmh,
            temperature_c
        );
RawAlerts
| summarize
    timestamp = min(timestamp),
    severity = max(severity),
    triggering_metric_value = min(triggering_value)
  by balloon_id, alert_type, bin(timestamp, SuppressWindow)
| extend
    alert_id = new_guid(),
    message = strcat(alert_type, " alert for balloon ", balloon_id,
                     ": value=", tostring(triggering_metric_value))
| project alert_id, balloon_id, timestamp, alert_type, severity,
          message, triggering_metric_value
```

### Q5: Weather Correlation

**Input**: `datetime_start`, `datetime_end`  
**Output schema**: Balloon telemetry enriched with nearest weather observation  
**Join**: 10-minute time bin + 15 km geographic proximity  
**Null handling**: Balloons with no nearby weather observation appear with null weather fields (left outer join)

| Output Column | Type | Description |
|---------------|------|-------------|
| `balloon_id` | string | Fleet identifier |
| `timestamp` | datetime | Telemetry timestamp |
| `latitude` | real | Balloon latitude |
| `longitude` | real | Balloon longitude |
| `altitude_m` | real | Balloon altitude |
| `temperature_c` | real | Balloon temperature |
| `speed_kmh` | real | Balloon speed |
| `flight_phase` | string | Flight state |
| `weather_temp` | real | Nearest weather station temperature |
| `weather_humidity` | real | Nearest weather station humidity |
| `weather_pressure` | real | Nearest weather station pressure |
| `weather_wind` | real | Nearest weather station wind speed |
| `distance_km` | real | Distance to weather station in km |

```kql
let TimeBinSize = 10m;
let ProximityKm = 15;
balloon_telemetry
| where timestamp between (datetime_start .. datetime_end)
| extend time_bin = bin(timestamp, TimeBinSize)
| join kind=leftouter (
    weather_observations
    | extend time_bin = bin(timestamp, TimeBinSize)
) on time_bin
| extend distance_km = geo_distance_2points(
    latitude, longitude,
    latitude1, longitude1
) / 1000.0
| where isnull(distance_km) or distance_km < ProximityKm
| summarize arg_min(distance_km, *) by balloon_id, time_bin
| project
    balloon_id, timestamp, latitude, longitude, altitude_m,
    temperature_c, speed_kmh, flight_phase,
    weather_temp = ambient_temperature_c,
    weather_humidity = humidity_pct,
    weather_pressure = atmospheric_pressure_mb,
    weather_wind = wind_speed_kmh1,
    distance_km
| order by balloon_id, timestamp
```

---

## Cross-Layer Alignment

This contract is the source of truth for the Eventhouse data layer. The following implementations must stay in sync:

| Layer | Implementation | Sync Mechanism |
|-------|---------------|----------------|
| **Python** | `TelemetryPayload` (Pydantic v2 BaseModel) | Field names match KQL columns |
| **KQL** | `.create table` commands | Column names/types defined here |
| **TypeScript** | Zod schema + TS interface (MCP server) | Field names match KQL columns |
| **React** | TypeScript interface (dashboard) | Field names match KQL columns |
| **Fabric IQ** | Ontology entity properties | Property names match KQL columns |

**Change policy**: Any modification to these table schemas, query contracts, or enum values MUST be propagated to all five layers in the same pull request (Constitution Principle III).
