# Quickstart: Activator/Reflex Rules Deployment

**Feature**: 003-activator-rules | **Date**: 2025-07-18
**Estimated Time**: 45 minutes (SC-011)

## Prerequisites

Before starting, ensure:

- [ ] **Feature 002 deployed**: `balloon_telemetry` Eventhouse table exists and is receiving data via Eventstream
- [ ] **IoT simulator running**: At least 1 balloon emitting telemetry every 5 seconds
- [ ] **Fabric workspace "skynav"** accessible with contributor permissions
- [ ] **IQ ontology populated**: At least Balloon, Pilot, Site, and RestrictedZone entities with test data
- [ ] **Teams channel provisioned**: Operations channel with incoming webhook configured
- [ ] **Power BI workspace**: Streaming dataset created (or will create in Step 4)
- [ ] **Environment variables set**: See Step 1 below

---

## Step 1: Configure Environment Variables (2 min)

Set the following environment variables. In development, use a `.env` file (ensure it's in `.gitignore`). In production, use Azure Key Vault references.

```bash
# Teams incoming webhook for operations channel
SKYNAV_TEAMS_WEBHOOK_URL=https://outlook.office.com/webhook/...

# Power BI streaming dataset push URL
SKYNAV_POWERBI_PUSH_URL=https://api.powerbi.com/beta/.../datasets/.../rows?key=...

# SkyNav MCP agent webhook endpoint
SKYNAV_MCP_WEBHOOK_URL=https://skynav-mcp.azurewebsites.net/api/alerts

# Email configuration (Low Battery rule)
SKYNAV_SMTP_HOST=smtp.office365.com
SKYNAV_SMTP_PORT=587
SKYNAV_SMTP_USERNAME=alerts@skynav.fr
SKYNAV_SMTP_PASSWORD=<from-key-vault>
SKYNAV_MAINTENANCE_EMAIL=maintenance@skynav.fr

# Rule configuration
SKYNAV_ALERT_SUPPRESSION_MINUTES=10
SKYNAV_FABRIC_WORKSPACE=skynav
SKYNAV_EVENTHOUSE_NAME=skynav-eventhouse

# Existing (from Feature 001/002)
SKYNAV_EVENTHUB_CONNECTION_STRING=<from-key-vault>
SKYNAV_EVENTHUB_NAME=balloon-telemetry
```

---

## Step 2: Apply Schema Extension — battery_pct (5 min)

### 2a. Update Eventhouse Table

Open the KQL queryset in the Fabric portal and run:

```kql
// Add battery_pct column to balloon_telemetry
.alter-merge table balloon_telemetry (battery_pct: real)
```

### 2b. Update Ingestion Mapping

```kql
// Update TelemetryMapping to include battery_pct (field 15)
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

### 2c. Verify Schema

```kql
// Confirm battery_pct column exists
balloon_telemetry | getschema

// Verify backward compatibility — existing records have null battery_pct
balloon_telemetry
| take 5
| project balloon_id, timestamp, battery_pct
```

---

## Step 3: Configure Activator Rules (20 min)

Open the **Activator** item in the Fabric workspace "skynav". For each rule below:

1. Click **New Rule**
2. Set the source to `balloon_telemetry` table
3. Configure the condition, enrichment, and action as specified

### Rule 1: Strong Wind Alert

| Setting | Value |
|---------|-------|
| **Name** | Strong Wind Alert |
| **Source** | `balloon_telemetry` |
| **Object** | `balloon_id` |
| **Condition** | `wind_speed_kmh > 25` sustained for 30 seconds |
| **Cooldown** | 10 minutes |
| **Action** | Teams — Incoming Webhook |
| **Webhook URL** | `$SKYNAV_TEAMS_WEBHOOK_URL` |
| **Card Template** | Use `strong-wind-card.json` from `src/activator/templates/` |

### Rule 2: Low Propane Warning

| Setting | Value |
|---------|-------|
| **Name** | Low Propane Warning |
| **Source** | `balloon_telemetry` |
| **Object** | `balloon_id` |
| **Condition** | `propane_level_pct < 20` |
| **Cooldown** | 10 minutes |
| **Action** | Power BI — Streaming Dataset |
| **Push URL** | `$SKYNAV_POWERBI_PUSH_URL` |
| **Schema** | See flattened Power BI schema in `contracts/alert-payloads.md` |

### Rule 3: Restricted Zone Approach

| Setting | Value |
|---------|-------|
| **Name** | Restricted Zone Approach |
| **Source** | `balloon_telemetry` |
| **Object** | `balloon_id` |
| **Condition** | `geo_distance_2points(longitude, latitude, zone_centroid_lon, zone_centroid_lat) < 2000` AND zone is currently active |
| **Cooldown** | 10 minutes |
| **Action** | Custom Endpoint (Webhook POST) |
| **Webhook URL** | `$SKYNAV_MCP_WEBHOOK_URL` |
| **Payload** | JSON per `contracts/alert-payloads.md` (Restricted Zone section) |

### Rule 4: Rapid Descent Critical

| Setting | Value |
|---------|-------|
| **Name** | Rapid Descent Critical |
| **Source** | `balloon_telemetry` |
| **Object** | `balloon_id` |
| **Condition** | Computed `vertical_speed < -3 m/s` sustained for 15 seconds |
| **Cooldown** | 10 minutes |
| **Action** | Teams — Incoming Webhook (critical priority) |
| **Webhook URL** | `$SKYNAV_TEAMS_WEBHOOK_URL` |
| **Card Template** | Use `rapid-descent-card.json` from `src/activator/templates/` |

### Rule 5: Low Battery Maintenance

| Setting | Value |
|---------|-------|
| **Name** | Low Battery Maintenance |
| **Source** | `balloon_telemetry` |
| **Object** | `balloon_id` |
| **Condition** | `battery_pct < 15` AND `battery_pct IS NOT NULL` |
| **Cooldown** | 10 minutes |
| **Action** | Email + Teams |
| **Email To** | `$SKYNAV_MAINTENANCE_EMAIL` |
| **Teams URL** | `$SKYNAV_TEAMS_WEBHOOK_URL` |
| **Template** | Use `low-battery-card.json` from `src/activator/templates/` |

---

## Step 4: Create Power BI Streaming Dataset (5 min)

1. Open Power BI service → Workspace "skynav"
2. Click **+ New** → **Streaming dataset** → **API**
3. Name: `SkyNav Low Propane Alerts`
4. Define columns:

| Column Name | Type |
|-------------|------|
| `balloon_id` | Text |
| `timestamp` | DateTime |
| `propane_level_pct` | Number |
| `latitude` | Number |
| `longitude` | Number |
| `nearest_site_1_name` | Text |
| `nearest_site_1_distance_km` | Number |
| `nearest_site_2_name` | Text |
| `nearest_site_2_distance_km` | Number |
| `nearest_site_3_name` | Text |
| `nearest_site_3_distance_km` | Number |
| `enrichment_status` | Text |

5. Enable **Historic data analysis** → Create
6. Copy the **Push URL** and set as `SKYNAV_POWERBI_PUSH_URL`

---

## Step 5: Configure IQ Ontology Enrichment (8 min)

### 5a. Verify IQ Entities Exist

Open Fabric IQ in the "skynav" workspace and confirm these entities are populated:

| Entity | Min Test Records | Key Fields to Verify |
|--------|-----------------|---------------------|
| Balloon | 3 (matching fleet.yaml) | balloon_id, registration, envelope_volume_m3 |
| Pilot | 3 | pilot_id, name, contact_phone |
| PilotBalloonCertification | 3 (junction) | pilot_id, balloon_id, certification_level |
| Site | 3 (Amboise, Chenonceau, Chaumont) | site_id, latitude, longitude, facilities |
| RestrictedZone | 1+ (e.g., Tours Airport CTR) | zone_id, centroid_lat/lon, active_start/end |
| Flight | 1+ (active) | flight_id, balloon_id, flight_hours |

### 5b. Test Enrichment Queries

Run each enrichment query from `contracts/activator-rules.md` manually in the KQL queryset to verify:
- Joins return expected data
- Left outer joins handle missing entities gracefully (return null, not error)
- Geo-distance calculations produce reasonable distances

---

## Step 6: Validate All Rules (5 min)

### 6a. Trigger Test Conditions

Use the IoT simulator with specific scenarios to trigger each rule:

```bash
# Run simulator with strong wind scenario
SKYNAV_SCENARIO=strong_wind python -m simulator.main

# Verify: Teams notification received with pilot name and certification
```

### 6b. Verify Each Rule

| Rule | How to Trigger | Expected Result |
|------|---------------|-----------------|
| Strong Wind | Set wind scenario (>25 km/h for 30s+) | Teams Adaptive Card in operations channel |
| Low Propane | Run until propane < 20% | Power BI streaming dataset updated |
| Restricted Zone | Position balloon near Tours Airport | Webhook POST to MCP endpoint |
| Rapid Descent | Emergency descent scenario (>3 m/s for 15s) | Critical Teams card with balloon details |
| Low Battery | Set battery_pct < 15% in telemetry | Email + Teams maintenance notification |

### 6c. Verify Suppression

Trigger any rule, then verify the same rule does NOT fire again for the same balloon within 10 minutes.

### 6d. Verify Graceful Degradation

Temporarily make an IQ entity unavailable and trigger a rule. Verify:
- Alert is still dispatched (not dropped)
- `enrichment_status` is "unavailable"
- Enrichment fields are null

---

## Troubleshooting

| Issue | Diagnosis | Solution |
|-------|-----------|----------|
| Rule not firing | Check if `balloon_telemetry` is receiving data | Verify Eventstream is running: `balloon_telemetry \| count` |
| Teams notification not received | Check webhook URL is valid | Test webhook URL with curl: `curl -X POST $SKYNAV_TEAMS_WEBHOOK_URL -H "Content-Type: application/json" -d '{"text":"test"}'` |
| Power BI push fails | Check push URL format | Verify dataset is set to "streaming" mode (not "push + streaming") |
| Webhook to MCP returns 404 | MCP endpoint not deployed | Verify MCP server is running and `/api/alerts` route exists |
| Enrichment always "unavailable" | IQ entities not populated | Check entity tables have data: `iq_balloons \| count` |
| Duplicate alerts within 10 min | Suppression not configured | Verify cooldown is set on each rule in Activator UI |
| battery_pct always null | Simulator not updated | Ensure Pydantic model includes `battery_pct` field and simulator generates values |
| Rule fires too late (> 30s) | Eventstream batch delay | Check Eventstream batch size/timeout settings (should be 1000 records / 5s timeout) |

---

## Validation Checklist

- [ ] All 5 rules are visible and active in Fabric Activator
- [ ] Schema extension: `battery_pct` column exists in `balloon_telemetry`
- [ ] Schema extension: `TelemetryMapping` includes `battery_pct`
- [ ] Strong Wind rule fires and delivers Teams notification
- [ ] Low Propane rule fires and updates Power BI dataset
- [ ] Restricted Zone rule fires and sends webhook to MCP
- [ ] Rapid Descent rule fires and delivers critical Teams notification
- [ ] Low Battery rule fires and sends email + Teams notification
- [ ] Duplicate suppression works (no repeat alerts within 10 min)
- [ ] Graceful degradation works (alerts dispatch without enrichment when IQ offline)
- [ ] Zero hardcoded secrets in any configuration
- [ ] Total deployment time ≤ 45 minutes
