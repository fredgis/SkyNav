# Data Model: Activator/Reflex Rules for Real-Time Balloon Monitoring

**Feature**: 003-activator-rules | **Date**: 2025-07-18 | **Phase**: 1

## Entity Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    Activator Rule Engine                        │
│                                                                 │
│  balloon_telemetry ──► [5 Rules] ──► Enriched Alerts ──► Actions│
│       (Eventhouse)        │              │                      │
│                           │              │                      │
│                    ┌──────┴──────┐       │                      │
│                    │ IQ Ontology │       │                      │
│                    │  6 Entities │       │                      │
│                    └─────────────┘       │                      │
│                                         ▼                      │
│                              ┌──────────────────┐              │
│                              │ Action Destinations│             │
│                              │ • Teams (Adaptive) │             │
│                              │ • Power BI Stream  │             │
│                              │ • Webhook (MCP)    │             │
│                              │ • Email            │             │
│                              └──────────────────┘              │
└─────────────────────────────────────────────────────────────────┘
```

## Entity Definitions

### 1. TelemetryPayload (Schema Extension)

**Source**: `src/simulator/models.py` (Python Pydantic v2)
**Change**: Add field 15 (`battery_pct`) to existing 14-field model

| # | Field | Type (Python) | Type (KQL) | Type (Zod) | Unit | Validation |
|---|-------|---------------|------------|------------|------|------------|
| 1 | `balloon_id` | `str` | `string` | `z.string()` | — | Required, non-empty |
| 2 | `timestamp` | `datetime` | `datetime` | `z.string().datetime()` | UTC | Required |
| 3 | `latitude` | `float` | `real` | `z.number()` | degrees | 47.0–47.5 (Loire Valley) |
| 4 | `longitude` | `float` | `real` | `z.number()` | degrees | 0.5–1.5 (Loire Valley) |
| 5 | `altitude_m` | `float` | `real` | `z.number()` | meters | ≥ 0 |
| 6 | `heading_deg` | `float` | `real` | `z.number()` | degrees | 0–360 |
| 7 | `speed_kmh` | `float` | `real` | `z.number()` | km/h | ≥ 0 |
| 8 | `wind_speed_kmh` | `float` | `real` | `z.number()` | km/h | ≥ 0 |
| 9 | `wind_direction_deg` | `float` | `real` | `z.number()` | degrees | 0–360 |
| 10 | `temperature_c` | `float` | `real` | `z.number()` | °C | — |
| 11 | `propane_level_pct` | `float` | `real` | `z.number()` | % | 0–100 |
| 12 | `passenger_count` | `int` | `int` | `z.number().int()` | — | ≥ 0 |
| 13 | `flight_phase` | `str` | `string` | `z.enum(...)` | — | preflight\|ascending\|cruising\|descending\|landed |
| 14 | `pilot_name` | `str` | `string` | `z.string()` | — | Required, non-empty |
| **15** | **`battery_pct`** | **`float \| None`** | **`real`** | **`z.number().optional()`** | **%** | **0–100, nullable (backward compat)** |

**State Transitions**: N/A (TelemetryPayload is an immutable snapshot, not a stateful entity)

**Validation Rules (battery_pct)**:
- Range: 0.0 ≤ battery_pct ≤ 100.0 when present
- Nullable: `None`/`null` is valid (sensor not equipped or pre-extension records)
- Low Battery rule: Only evaluates when `battery_pct IS NOT NULL AND battery_pct < 15`

---

### 2. ActivatorRule

**Purpose**: Configuration definition for each of the 5 monitoring rules

| Field | Type | Description |
|-------|------|-------------|
| `rule_id` | `string` | Unique identifier (e.g., `rule-strong-wind`) |
| `rule_name` | `string` | Display name (e.g., "Strong Wind Alert") |
| `severity` | `enum` | `critical` \| `warning` \| `info` |
| `condition_type` | `enum` | `threshold` \| `sustained` \| `proximity` |
| `condition_expression` | `string` | KQL condition (e.g., `wind_speed_kmh > 25`) |
| `sustained_duration_s` | `int \| null` | Duration window in seconds (30 for wind, 15 for descent, null for instant) |
| `iq_entity` | `string` | Target IQ entity for enrichment (e.g., `Pilot`, `Balloon`, `Site`) |
| `iq_enrichment_query` | `string` | KQL join/filter for ontology enrichment |
| `action_destination` | `enum` | `teams_adaptive_card` \| `powerbi_streaming` \| `webhook` \| `email` |
| `suppression_window_min` | `int` | Duplicate suppression window (default: 10) |
| `enabled` | `bool` | Whether the rule is active |

**Rule Instance Definitions**:

| Rule ID | Severity | Condition | Sustained | IQ Entity | Destination |
|---------|----------|-----------|-----------|-----------|-------------|
| `rule-strong-wind` | warning | `wind_speed_kmh > 25` | 30s | Pilot | Teams |
| `rule-low-propane` | warning | `propane_level_pct < 20` | — | Site | Power BI |
| `rule-restricted-zone` | warning | `geo_distance < 2000m` | — | RestrictedZone | Webhook |
| `rule-rapid-descent` | critical | `vertical_speed < -3 m/s` | 15s | Balloon | Teams |
| `rule-low-battery` | info | `battery_pct < 15` | — | Flight | Email + Teams |

---

### 3. EnrichedAlert

**Purpose**: The output payload dispatched to action destinations after IQ ontology enrichment

| Field | Type | Description | Source |
|-------|------|-------------|--------|
| `alert_id` | `string` | Unique alert identifier (UUID) | Generated |
| `alert_type` | `string` | Rule identifier (e.g., `strong_wind`) | Rule config |
| `severity` | `string` | `critical` \| `warning` \| `info` | Rule config |
| `balloon_id` | `string` | Triggering balloon identifier | Telemetry |
| `timestamp` | `datetime` | Alert generation timestamp | System |
| `trigger_timestamp` | `datetime` | Telemetry record timestamp that triggered the condition | Telemetry |
| `latitude` | `float` | Balloon GPS latitude at trigger time | Telemetry |
| `longitude` | `float` | Balloon GPS longitude at trigger time | Telemetry |
| `altitude_m` | `float` | Balloon altitude at trigger time | Telemetry |
| `flight_phase` | `string` | Current flight phase | Telemetry |
| `enrichment_status` | `string` | `enriched` \| `unavailable` \| `not_found` | Enrichment |
| `enrichment_data` | `object` | Rule-specific enriched data (see below) | IQ Ontology |
| `rule_specific_data` | `object` | Rule-specific telemetry metrics (see below) | Telemetry |

**Rule-Specific Enrichment Data**:

#### Strong Wind Alert (`enrichment_data`)
| Field | Type | Source |
|-------|------|--------|
| `pilot_name` | `string \| null` | IQ Pilot entity |
| `certification_level` | `string \| null` | IQ PilotBalloonCertification junction |
| `wind_speed_kmh` | `float` | Telemetry |
| `wind_direction_deg` | `float` | Telemetry |

#### Low Propane Alert (`enrichment_data`)
| Field | Type | Source |
|-------|------|--------|
| `propane_level_pct` | `float` | Telemetry |
| `nearest_sites` | `array[Site]` | IQ Site entity (max 3) |

Each `Site` in the array:
| Field | Type |
|-------|------|
| `site_name` | `string` |
| `latitude` | `float` |
| `longitude` | `float` |
| `elevation_m` | `float` |
| `facilities` | `string` |
| `distance_km` | `float` |

#### Restricted Zone Alert (`enrichment_data`)
| Field | Type | Source |
|-------|------|--------|
| `zone_id` | `string` | IQ RestrictedZone entity |
| `zone_name` | `string \| null` | IQ RestrictedZone entity |
| `distance_km` | `float` | Computed |
| `boundary_coordinates` | `array` | IQ RestrictedZone entity |
| `altitude_floor_m` | `float \| null` | IQ RestrictedZone entity |
| `altitude_ceiling_m` | `float \| null` | IQ RestrictedZone entity |
| `active_start` | `datetime \| null` | IQ RestrictedZone entity |
| `active_end` | `datetime \| null` | IQ RestrictedZone entity |

#### Rapid Descent Alert (`enrichment_data`)
| Field | Type | Source |
|-------|------|--------|
| `vertical_speed_ms` | `float` | Computed from telemetry |
| `registration` | `string \| null` | IQ Balloon entity |
| `envelope_volume_m3` | `float \| null` | IQ Balloon entity |
| `max_payload_kg` | `float \| null` | IQ Balloon entity |
| `pilot_name` | `string` | Telemetry |

#### Low Battery Alert (`enrichment_data`)
| Field | Type | Source |
|-------|------|--------|
| `battery_pct` | `float` | Telemetry |
| `flight_hours` | `float \| null` | IQ Flight entity |
| `maintenance_ticket_ref` | `string` | Generated (format: `MT-{balloon_id}-{date}`) |

---

### 4. IQ Ontology Entities (Reference)

These entities are defined in the Fabric IQ ontology and consumed (read-only) by the Activator rules for enrichment.

#### Balloon
| Field | Type | Description |
|-------|------|-------------|
| `balloon_id` | `string` (PK) | Matches telemetry `balloon_id` |
| `registration` | `string` | Aviation registration number |
| `name` | `string` | Display name (e.g., "Le Roi Soleil") |
| `envelope_type` | `string` | Envelope model (e.g., "Cameron A-210") |
| `envelope_volume_m3` | `float` | Envelope volume in m³ |
| `max_payload_kg` | `float` | Maximum payload capacity |
| `max_passengers` | `int` | Maximum passenger count |

#### Pilot
| Field | Type | Description |
|-------|------|-------------|
| `pilot_id` | `string` (PK) | Unique pilot identifier |
| `name` | `string` | Full display name |
| `license_number` | `string` | Aviation license reference |
| `contact_phone` | `string` | Emergency contact number |
| `contact_email` | `string` | Email address |

#### PilotBalloonCertification (Junction)
| Field | Type | Description |
|-------|------|-------------|
| `pilot_id` | `string` (FK) | Reference to Pilot |
| `balloon_id` | `string` (FK) | Reference to Balloon |
| `certification_level` | `string` | e.g., "Night-Flight Certified", "Altitude Certified" |
| `certified_date` | `datetime` | Certification date |
| `expires_date` | `datetime` | Expiration date |

#### Flight
| Field | Type | Description |
|-------|------|-------------|
| `flight_id` | `string` (PK) | Unique flight identifier |
| `balloon_id` | `string` (FK) | Reference to Balloon |
| `pilot_id` | `string` (FK) | Reference to Pilot |
| `departure_time` | `datetime` | Scheduled/actual departure |
| `landing_time` | `datetime \| null` | Actual landing (null if in-flight) |
| `departure_site_id` | `string` (FK) | Reference to Site |
| `landing_site_id` | `string \| null` (FK) | Reference to Site |
| `flight_hours` | `float` | Accumulated flight hours |
| `status` | `string` | active \| completed \| cancelled |

#### Site
| Field | Type | Description |
|-------|------|-------------|
| `site_id` | `string` (PK) | Unique site identifier |
| `name` | `string` | Site display name (e.g., "Amboise") |
| `latitude` | `float` | GPS latitude |
| `longitude` | `float` | GPS longitude |
| `elevation_m` | `float` | Elevation above sea level |
| `facilities` | `string` | Available facilities description |
| `site_type` | `string` | launch \| landing \| both |

#### RestrictedZone
| Field | Type | Description |
|-------|------|-------------|
| `zone_id` | `string` (PK) | Unique zone identifier |
| `name` | `string` | Zone name (e.g., "Tours Airport CTR") |
| `boundary_geojson` | `dynamic` | GeoJSON polygon defining the zone boundary |
| `centroid_lat` | `float` | Zone centroid latitude (for distance calculations) |
| `centroid_lon` | `float` | Zone centroid longitude |
| `altitude_floor_m` | `float` | Lower altitude limit |
| `altitude_ceiling_m` | `float` | Upper altitude limit |
| `controlling_authority` | `string` | Controlling ATC authority |
| `active_start` | `datetime` | Active period start |
| `active_end` | `datetime` | Active period end |
| `is_active` | `bool` | Currently active flag |
| `zone_type` | `string` | military \| airport \| temporary \| permanent |

#### WeatherWindow
| Field | Type | Description |
|-------|------|-------------|
| `weather_id` | `string` (PK) | Unique weather window identifier |
| `site_id` | `string` (FK) | Reference to Site |
| `forecast_time` | `datetime` | Forecast valid time |
| `temperature_c` | `float` | Forecast temperature |
| `wind_speed_kmh` | `float` | Forecast wind speed |
| `wind_direction_deg` | `float` | Forecast wind direction |
| `precipitation_mm` | `float` | Forecast precipitation |
| `visibility_km` | `float` | Forecast visibility |
| `flight_suitable` | `bool` | Whether conditions are suitable for flight |

---

## Entity Relationships

```
                    ┌──────────────────┐
                    │   WeatherWindow  │
                    │  (forecast data) │
                    └────────┬─────────┘
                             │ N:1
                             ▼
┌──────────┐   N:N    ┌─────────────┐    1:N    ┌──────────┐
│  Pilot   │◄────────►│   Balloon   │──────────►│  Flight  │
│          │  (via     │             │           │          │
│          │  PilotBal │             │           │          │
│          │  loonCert)│             │           │          │
└──────────┘          └─────────────┘           └────┬─────┘
                                                     │ N:1
                                                     ▼
                                                ┌──────────┐
                                                │   Site   │
                                                │(launch/  │
                                                │ landing) │
                                                └────┬─────┘
                                                     │ proximity
                                                     ▼
                                              ┌──────────────┐
                                              │RestrictedZone│
                                              │ (airspace)   │
                                              └──────────────┘
```

## Cross-Layer Data Contract Alignment (Constitution Principle III)

| Entity | Python (Pydantic) | KQL (Eventhouse) | TypeScript (Zod) | React | Fabric IQ |
|--------|-------------------|------------------|------------------|-------|-----------|
| TelemetryPayload | `models.py` (15 fields) | `balloon_telemetry` table | `telemetry.schema.ts` | `TelemetryRecord` interface | — |
| Balloon | — | — | — | — | IQ entity (read-only) |
| Pilot | — | — | — | — | IQ entity (read-only) |
| Flight | — | — | — | — | IQ entity (read-only) |
| Site | — | — | — | — | IQ entity (read-only) |
| RestrictedZone | — | — | — | — | IQ entity (read-only) |
| WeatherWindow | — | — | — | — | IQ entity (read-only) |
| EnrichedAlert | — | `flight_alerts` table | `alert.schema.ts` | `AlertRecord` interface | — |

**Change Policy**: Any modification to `TelemetryPayload` (including the `battery_pct` addition) MUST be propagated to all layers marked with data in the same PR. IQ entities are managed externally and consumed read-only by this feature.

## Alert Threshold Summary

| Rule | Field | Threshold | Duration | Severity |
|------|-------|-----------|----------|----------|
| Strong Wind | `wind_speed_kmh` | > 25 | 30s sustained | warning |
| Low Propane | `propane_level_pct` | < 20 | instant | warning |
| Restricted Zone | computed distance | < 2 km | instant | warning |
| Rapid Descent | computed vertical speed | < -3 m/s | 15s sustained | critical |
| Low Battery | `battery_pct` | < 15 | instant | info |

## Suppression State

Each active suppression is tracked as a tuple `(rule_id, balloon_id, last_fired_at)`:

| State | Meaning |
|-------|---------|
| **No entry** | Rule has never fired for this balloon → evaluate normally |
| **Entry with `now() - last_fired_at` < suppression_window** | Within cooldown → suppress alert |
| **Entry with `now() - last_fired_at` ≥ suppression_window** | Cooldown expired → evaluate normally, update `last_fired_at` if triggered |

Suppression is managed by Fabric Activator's built-in cooldown mechanism (configurable via `SKYNAV_ALERT_SUPPRESSION_MINUTES`, default: 10 minutes).

---

## Infrastructure Components

Each infrastructure component represents a provisioned resource required by the Activator rule engine.

### InfrastructureComponent

| Field | Type | Description |
|-------|------|-------------|
| `component_id` | `string` | Unique identifier (e.g., `infra-data-source`) |
| `component_type` | `enum` | `data_source` \| `teams_webhook` \| `powerbi_streaming` \| `http_webhook` |
| `display_name` | `string` | Human-readable name (e.g., "Eventhouse Data Source Connection") |
| `env_variable` | `string` | Environment variable holding the connection/URL (e.g., `SKYNAV_TEAMS_WEBHOOK_URL`) |
| `provisioning_method` | `enum` | `portal` \| `rest_api` \| `cli` |
| `health_check` | `string` | Validation command or portal check to verify operational status |
| `depends_on` | `string[]` | List of component_ids this component requires |
| `used_by_rules` | `string[]` | List of rule_ids that depend on this component |

**Component Instances**:

| Component ID | Type | Env Variable | Provisioning | Used By Rules |
|-------------|------|-------------|--------------|---------------|
| `infra-data-source` | `data_source` | `SKYNAV_EVENTHOUSE_NAME` | Fabric portal | All 5 rules |
| `infra-teams-webhook` | `teams_webhook` | `SKYNAV_TEAMS_WEBHOOK_URL` | Teams admin portal | `rule-strong-wind`, `rule-rapid-descent`, `rule-low-battery` |
| `infra-powerbi-stream` | `powerbi_streaming` | `SKYNAV_POWERBI_PUSH_URL` | Power BI portal | `rule-low-propane` |
| `infra-agent-webhook` | `http_webhook` | `SKYNAV_MCP_WEBHOOK_URL` | Pre-existing | `rule-restricted-zone` |

### Webhook Integration Points

| Destination | HTTP Method | Content-Type | Auth | Rate Limit | Retry Policy |
|-------------|------------|-------------|------|------------|-------------|
| Teams incoming webhook | POST | `application/json` | URL token (embedded in webhook URL) | 4 msg/sec | Activator built-in retry (3 attempts) |
| Power BI push dataset | POST | `application/json` | URL key (embedded in push URL) | 10K rows/hour | Activator built-in retry (3 attempts) |
| SkyNav Agent webhook | POST | `application/json` | Bearer token via `SKYNAV_AGENT_WEBHOOK_TOKEN` | No limit (application-controlled) | Activator built-in retry (3 attempts) |
| SMTP (Low Battery email) | SMTP/TLS | MIME | `SKYNAV_SMTP_USERNAME` / `SKYNAV_SMTP_PASSWORD` | ISP-dependent | No automatic retry |
