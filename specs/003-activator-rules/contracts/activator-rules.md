# Activator Rule Contracts: Condition Definitions

**Feature**: 003-activator-rules | **Date**: 2025-07-18

## Rule 1: Strong Wind Alert

**Rule ID**: `rule-strong-wind`
**Severity**: Warning
**Condition Type**: Sustained (30 seconds)
**Action Destination**: Microsoft Teams (Adaptive Card)
**IQ Enrichment**: Pilot entity via PilotBalloonCertification junction

### Condition Expression (KQL)

```kql
// Strong Wind: wind_speed_kmh > 25 sustained for 30 consecutive seconds
// Evaluates on each incoming telemetry batch
let suppression_window = 10m;  // configurable via SKYNAV_ALERT_SUPPRESSION_MINUTES
let sustained_duration = 30s;
let wind_threshold = 25.0;
//
balloon_telemetry
| where timestamp > ago(sustained_duration)
| summarize
    min_wind = min(wind_speed_kmh),
    max_wind = max(wind_speed_kmh),
    avg_wind = avg(wind_speed_kmh),
    record_count = count(),
    first_ts = min(timestamp),
    last_ts = max(timestamp),
    latest_lat = arg_max(timestamp, latitude).latitude,
    latest_lon = arg_max(timestamp, longitude).longitude,
    latest_heading = arg_max(timestamp, heading_deg).heading_deg,
    latest_wind_dir = arg_max(timestamp, wind_direction_deg).wind_direction_deg,
    latest_pilot = arg_max(timestamp, pilot_name).pilot_name
  by balloon_id
| where min_wind > wind_threshold
    and record_count >= 3  // At least 3 records in 30s window (5s interval)
    and (last_ts - first_ts) >= 20s  // Actual time span check (allow 10s tolerance)
```

### IQ Enrichment Query

```kql
// Enrich with Pilot name and certification level
// Uses left outer join for graceful degradation (FR-014)
<strong_wind_trigger>
| join kind=leftouter (
    iq_pilot_balloon_certification
    | project balloon_id, pilot_id, certification_level, certified_date
) on balloon_id
| join kind=leftouter (
    iq_pilots
    | project pilot_id, pilot_name_iq = name, contact_phone, contact_email
) on pilot_id
| extend enrichment_status = iff(isempty(pilot_name_iq), "unavailable", "enriched")
```

### Suppression Logic

```kql
// Exclude balloons that already had a strong_wind alert within suppression_window
| join kind=leftanti (
    flight_alerts
    | where alert_type == "strong_wind"
    | where timestamp > ago(suppression_window)
    | project balloon_id
) on balloon_id
```

---

## Rule 2: Low Propane Warning

**Rule ID**: `rule-low-propane`
**Severity**: Warning
**Condition Type**: Instant threshold
**Action Destination**: Power BI Streaming Dataset
**IQ Enrichment**: Site entity (nearest 3 by proximity)

### Condition Expression (KQL)

```kql
// Low Propane: propane_level_pct < 20 on any single record
let suppression_window = 10m;
let propane_threshold = 20.0;
//
balloon_telemetry
| where timestamp > ago(1m)  // Evaluate latest batch
| where propane_level_pct < propane_threshold
| summarize arg_max(timestamp, *) by balloon_id  // Latest record per balloon
```

### IQ Enrichment Query

```kql
// Enrich with nearest 3 landing sites
// Uses geo_distance_2points for proximity calculation
<low_propane_trigger>
| extend dummy = 1
| join kind=leftouter (
    iq_sites
    | where site_type in ("landing", "both")
    | extend dummy = 1
) on dummy
| project-away dummy, dummy1
| extend distance_km = geo_distance_2points(longitude, latitude,
    site_longitude, site_latitude) / 1000.0
| sort by balloon_id asc, distance_km asc
| serialize
| extend site_rank = row_number(1, prev(balloon_id) != balloon_id)
| where site_rank <= 3
| extend enrichment_status = iff(isempty(site_name), "unavailable", "enriched")
```

### Power BI Push Payload

```json
{
  "balloon_id": "{balloon_id}",
  "timestamp": "{timestamp}",
  "propane_level_pct": "{propane_level_pct}",
  "latitude": "{latitude}",
  "longitude": "{longitude}",
  "nearest_site_1_name": "{site_1_name}",
  "nearest_site_1_distance_km": "{site_1_distance}",
  "nearest_site_2_name": "{site_2_name}",
  "nearest_site_2_distance_km": "{site_2_distance}",
  "nearest_site_3_name": "{site_3_name}",
  "nearest_site_3_distance_km": "{site_3_distance}",
  "enrichment_status": "{enrichment_status}"
}
```

---

## Rule 3: Restricted Zone Approach Warning

**Rule ID**: `rule-restricted-zone`
**Severity**: Warning
**Condition Type**: Proximity threshold (< 2 km)
**Action Destination**: Webhook POST (SkyNav MCP agent)
**IQ Enrichment**: RestrictedZone entity

### Condition Expression (KQL)

```kql
// Restricted Zone Approach: balloon within 2 km of active restricted zone
let suppression_window = 10m;
let proximity_threshold_m = 2000;  // 2 km in meters
//
balloon_telemetry
| where timestamp > ago(1m)
| summarize arg_max(timestamp, *) by balloon_id
| extend dummy = 1
| join kind=inner (
    iq_restricted_zones
    | where is_active == true
    | where active_start <= now() and active_end >= now()  // FR-022: only active zones
    | extend dummy = 1
) on dummy
| project-away dummy, dummy1
| extend distance_m = geo_distance_2points(
    longitude, latitude,
    centroid_lon, centroid_lat
)
| where distance_m < proximity_threshold_m
| extend distance_km = distance_m / 1000.0
```

### Webhook Payload (JSON POST to SkyNav MCP)

```json
{
  "alert_type": "restricted_zone_approach",
  "alert_id": "{generated_uuid}",
  "severity": "warning",
  "balloon_id": "{balloon_id}",
  "timestamp": "{timestamp}",
  "balloon_position": {
    "latitude": "{latitude}",
    "longitude": "{longitude}",
    "altitude_m": "{altitude_m}"
  },
  "zone": {
    "zone_id": "{zone_id}",
    "zone_name": "{zone_name}",
    "distance_km": "{distance_km}",
    "boundary_coordinates": "{boundary_geojson}",
    "altitude_floor_m": "{altitude_floor_m}",
    "altitude_ceiling_m": "{altitude_ceiling_m}",
    "active_start": "{active_start}",
    "active_end": "{active_end}",
    "controlling_authority": "{controlling_authority}"
  },
  "enrichment_status": "{enrichment_status}"
}
```

---

## Rule 4: Rapid Descent Critical Alert

**Rule ID**: `rule-rapid-descent`
**Severity**: Critical
**Condition Type**: Sustained (15 seconds)
**Action Destination**: Microsoft Teams (Critical-Priority Adaptive Card)
**IQ Enrichment**: Balloon entity

### Condition Expression (KQL)

```kql
// Rapid Descent: vertical speed < -3 m/s sustained for 15 seconds
// Vertical speed computed from altitude delta / time delta
let suppression_window = 10m;
let sustained_duration = 15s;
let descent_threshold = -3.0;  // m/s (negative = descending)
//
balloon_telemetry
| where timestamp > ago(sustained_duration)
| sort by balloon_id asc, timestamp asc
| serialize
| extend prev_alt = prev(altitude_m, 1),
         prev_ts = prev(timestamp, 1),
         prev_balloon = prev(balloon_id, 1)
| where balloon_id == prev_balloon  // Same balloon only
| extend time_delta_s = datetime_diff('second', timestamp, prev_ts),
         alt_delta_m = altitude_m - prev_alt
| where time_delta_s > 0 and time_delta_s <= 10  // Valid consecutive records (gap < 10s)
| extend vertical_speed_ms = alt_delta_m / todouble(time_delta_s)
| summarize
    min_vs = min(vertical_speed_ms),
    max_vs = max(vertical_speed_ms),
    avg_vs = avg(vertical_speed_ms),
    record_count = count(),
    first_ts = min(timestamp),
    last_ts = max(timestamp),
    latest_alt = arg_max(timestamp, altitude_m).altitude_m,
    latest_lat = arg_max(timestamp, latitude).latitude,
    latest_lon = arg_max(timestamp, longitude).longitude,
    latest_pilot = arg_max(timestamp, pilot_name).pilot_name
  by balloon_id
| where max_vs < descent_threshold  // ALL segments descending faster than 3 m/s
    and record_count >= 2  // At least 2 segment calculations
    and (last_ts - first_ts) >= 10s  // Time span check
```

### IQ Enrichment Query

```kql
// Enrich with Balloon registration details
<rapid_descent_trigger>
| join kind=leftouter (
    iq_balloons
    | project balloon_id, registration, envelope_type,
              envelope_volume_m3, max_payload_kg, max_passengers
) on balloon_id
| extend enrichment_status = iff(isempty(registration), "unavailable", "enriched")
```

---

## Rule 5: Low Battery Maintenance Notification

**Rule ID**: `rule-low-battery`
**Severity**: Info
**Condition Type**: Instant threshold
**Action Destination**: Email + Microsoft Teams
**IQ Enrichment**: Flight entity (flight context)

### Condition Expression (KQL)

```kql
// Low Battery: battery_pct < 15 on any single record
// FR-008: Skip records where battery_pct is null (backward compatibility)
let suppression_window = 10m;
let battery_threshold = 15.0;
//
balloon_telemetry
| where timestamp > ago(1m)
| where isnotnull(battery_pct)  // FR-008: Skip null battery_pct
| where battery_pct < battery_threshold
| summarize arg_max(timestamp, *) by balloon_id
```

### IQ Enrichment Query

```kql
// Enrich with Flight context
<low_battery_trigger>
| join kind=leftouter (
    iq_flights
    | where status == "active"
    | project balloon_id, flight_id, departure_time, flight_hours
) on balloon_id
| extend enrichment_status = iff(isempty(flight_id), "unavailable", "enriched")
| extend maintenance_ticket_ref = strcat("MT-", balloon_id, "-",
    format_datetime(now(), "yyyyMMdd"))
```

---

## Schema Extension: battery_pct Column Addition

### Eventhouse Table Alteration

```kql
// Add battery_pct column to existing balloon_telemetry table
// Existing rows will have null values (backward compatible)
.alter-merge table balloon_telemetry (battery_pct: real)
```

### Updated Ingestion Mapping

```kql
// Update TelemetryMapping to include battery_pct
// Uses JSONPath — missing field in JSON payload maps to null
.alter table balloon_telemetry ingestion json mapping "TelemetryMapping"
'['
'  {"column": "balloon_id",          "path": "$.balloon_id",          "datatype": "string"},'
'  {"column": "timestamp",           "path": "$.timestamp",           "datatype": "datetime"},'
'  {"column": "latitude",            "path": "$.latitude",            "datatype": "real"},'
'  {"column": "longitude",           "path": "$.longitude",           "datatype": "real"},'
'  {"column": "altitude_m",          "path": "$.altitude_m",          "datatype": "real"},'
'  {"column": "heading_deg",         "path": "$.heading_deg",         "datatype": "real"},'
'  {"column": "speed_kmh",           "path": "$.speed_kmh",           "datatype": "real"},'
'  {"column": "wind_speed_kmh",      "path": "$.wind_speed_kmh",      "datatype": "real"},'
'  {"column": "wind_direction_deg",  "path": "$.wind_direction_deg",  "datatype": "real"},'
'  {"column": "temperature_c",       "path": "$.temperature_c",       "datatype": "real"},'
'  {"column": "propane_level_pct",   "path": "$.propane_level_pct",   "datatype": "real"},'
'  {"column": "passenger_count",     "path": "$.passenger_count",     "datatype": "int"},'
'  {"column": "flight_phase",        "path": "$.flight_phase",        "datatype": "string"},'
'  {"column": "pilot_name",          "path": "$.pilot_name",          "datatype": "string"},'
'  {"column": "battery_pct",         "path": "$.battery_pct",         "datatype": "real"}'
']'
```

---

## Requirements Traceability

| Contract | Requirements Covered |
|----------|---------------------|
| Rule 1 (Strong Wind) | FR-002, FR-010, FR-015, FR-020, FR-021, FR-023, FR-024 |
| Rule 2 (Low Propane) | FR-003, FR-011, FR-016, FR-020, FR-023, FR-024 |
| Rule 3 (Restricted Zone) | FR-004, FR-012, FR-017, FR-020, FR-022, FR-023, FR-024 |
| Rule 4 (Rapid Descent) | FR-005, FR-013, FR-018, FR-020, FR-021, FR-023, FR-024 |
| Rule 5 (Low Battery) | FR-006, FR-008, FR-019, FR-020, FR-023, FR-024 |
| Schema Extension | FR-007 |
| All Rules (enrichment) | FR-009, FR-014 |
| All Rules (independence) | FR-001, FR-023 |
