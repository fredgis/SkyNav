# Quickstart: Eventhouse KQL Data Platform

**Feature**: 002-eventhouse-kql

## Prerequisites

- Azure CLI installed and logged in (`az login`)
- Subscription set: `az account set --subscription "ME-MngEnvMCAP294737-frgisber-1"`
- Microsoft Fabric workspace "skynav" with capacity assigned
- IoT simulator (feature 001) operational and able to emit telemetry

## Environment Variables Checklist

| Variable | Purpose | Source |
|----------|---------|--------|
| `SKYNAV_EVENTHUB_CONNECTION_STRING` | Event Hub connection (simulator-send, Send) | `provision.sh` output |
| `SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING` | Event Hub connection (fabric-listen, Listen) | `provision.sh` output |
| `SKYNAV_EVENTHUB_NAME` | Event Hub entity name | `balloon-telemetry` |

## Deployment Runbook (ordered steps)

### Step 1: Provision Azure Event Hub

Run the provisioning script from the repository root:

```bash
chmod +x infrastructure/eventhub/provision.sh
./infrastructure/eventhub/provision.sh
```

This creates:
- Event Hub namespace `skynav-eventhub-ns` (Standard SKU, francecentral)
- Event Hub `balloon-telemetry` (4 partitions)
- Policies: `simulator-send` (Send), `fabric-listen` (Listen)

Copy the connection strings from the output and set them as environment variables.

### Step 2: Create Eventhouse (Fabric Portal)

1. Navigate to the **skynav** Fabric workspace
2. Click **+ New item** → **Eventhouse**
3. Name: `skynav-eventhouse`
4. Wait for provisioning to complete (typically 1–2 minutes)
5. A KQL database `skynav-db` is auto-created with the Eventhouse

### Step 3: Create KQL Tables

Open the Eventhouse Query Editor and run the scripts **in order**:

**3a. Run `src/eventhouse/tables.kql`** — creates all 4 tables

```kql
// 1. Balloon Telemetry Table (14 fields from IoT simulator)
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

// 2. Weather Observations Table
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

// 3. Flight Alerts Table
.create table flight_alerts (
    alert_id: string,
    balloon_id: string,
    timestamp: datetime,
    alert_type: string,
    severity: string,
    message: string,
    triggering_metric_value: real
)

// 4. Dead Letter Table (for malformed records)
.create table telemetry_dead_letter (
    raw_payload: string,
    error_message: string,
    ingestion_timestamp: datetime
)
```

**3b. Run `src/eventhouse/mappings.kql`** — creates TelemetryMapping

### Step 4: Create Ingestion Mapping

Already in `src/eventhouse/mappings.kql`. Paste and run:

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

### Step 5: Set Retention and Caching Policies

**3c. Run `src/eventhouse/policies.kql`** — sets retention and caching. Paste and run:

```kql
// Retention
.alter-merge table balloon_telemetry policy retention softdelete = 90d recoverability = enabled
.alter-merge table weather_observations policy retention softdelete = 60d recoverability = enabled
.alter-merge table flight_alerts policy retention softdelete = 30d recoverability = enabled
.alter-merge table telemetry_dead_letter policy retention softdelete = 7d recoverability = enabled

// Caching (7-day hot cache for fast queries)
.alter table balloon_telemetry policy caching hot = 7d
.alter table weather_observations policy caching hot = 7d
.alter table flight_alerts policy caching hot = 7d
.alter table telemetry_dead_letter policy caching hot = 7d
```

### Step 5b: Deploy Update Policies (Alert Evaluation)

**3d. Run `src/eventhouse/update-policies.kql`** — creates the `EvaluateAlerts` function. Paste and run the contents of the file in Query Editor.

### Step 5c: Verify Schema Deployment

**3e. Run `src/eventhouse/verify-schema.kql`** — validates all tables, mappings, and policies are correctly deployed.

### Step 6: Configure Eventstream Pipeline

1. In the **skynav** Fabric workspace, click **+ New item** → **Eventstream**
2. Name: `balloon-telemetry-stream`
3. **Add Source**:
   - Type: **Azure Event Hubs**
   - Connection: Use `SKYNAV_EVENTHUB_CONNECTION_STRING`
   - Event Hub name: The entity name from `SKYNAV_EVENTHUB_NAME`
   - Consumer group: `$Default`
   - Data format: **JSON**
4. **Add Destination**:
   - Type: **Eventhouse** (KQL Database)
   - Database: `skynav-eventhouse`
   - Table: `balloon_telemetry`
   - Ingestion mapping: `TelemetryMapping`
   - Batch size: 1000 records
   - Batch timeout: 5 seconds
5. **Configure Error Handling** (optional):
   - Route failed records to `telemetry_dead_letter` table or a separate storage container

## Step 6: Verify Ingestion

Start the IoT simulator and verify data flows end-to-end:

```bash
# Start the simulator (ensure Event Hub connection is set)
export SKYNAV_EVENTHUB_CONNECTION_STRING="<simulator-send connection string from provision.sh>"
export SKYNAV_EVENTHUB_NAME="balloon-telemetry"
cd SkyNav/src
python -m simulator.main
```

Wait 30 seconds, then run `src/eventhouse/queries/verify-ingestion.kql` in the Eventhouse Query Editor.

## Step 7: Run Operational Queries

All query scripts are in `src/eventhouse/queries/`. Open in the Eventhouse Query Editor:

| Query | Script | Description |
|-------|--------|-------------|
| Fleet Position | `queries/fleet-position.kql` | Latest position per balloon |
| Time-Series Agg | `queries/time-series-agg.kql` | 5-minute bin aggregations |
| Anomaly Detection | `queries/anomaly-detection.kql` | Altitude + temperature anomalies |
| Alert Generation | `queries/alert-generation.kql` | Threshold alerts with dedup |
| Weather Correlation | `queries/weather-correlation.kql` | Telemetry × weather join |
| Operational Health | `queries/operational-health.kql` | Pipeline monitoring |

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SKYNAV_EVENTHUB_CONNECTION_STRING` | Yes | — | Event Hub connection (simulator-send policy) |
| `SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING` | Yes | — | Event Hub connection (fabric-listen policy) |
| `SKYNAV_EVENTHUB_NAME` | Yes | `balloon-telemetry` | Event Hub entity name |
| `SKYNAV_SCENARIO` | No | `normal` | Simulator flight scenario |
| `SKYNAV_FLEET_SIZE` | No | `3` | Number of simulated balloons |

## Troubleshooting

| Symptom | Check | Fix |
|---------|-------|-----|
| No data in Eventhouse | Verify Eventstream is running; check Event Hub connection string | Re-enter connection string in Eventstream source config |
| Partial fields missing | Check ingestion mapping matches JSON field names | Re-run `mappings.kql` — field names must match Python model exactly |
| High ingestion latency (>30s) | Run verify-ingestion.kql latency query | Reduce Eventstream batch timeout (default 5s) |
| Dead letter records | Check `telemetry_dead_letter` table for error messages | Fix upstream JSON format; check simulator version |
| `provision.sh` fails | Verify `az login` is active; check subscription access | Run `az account set --subscription "ME-MngEnvMCAP294737-frgisber-1"` |
| Namespace already exists | Script is idempotent — will skip existing resources | Safe to re-run |
| Alerts not generating | Ensure thresholds are breached (propane <15%, alt >1500m) | Run alert-generation.kql manually to test |
| Tables not created | Verify you're in the correct KQL database (skynav-db) | Select database in Query Editor dropdown |
| High latency (> 30s) | Check Eventstream batch timeout setting (should be ≤ 5s) |
| Dead letters growing | Check simulator JSON output format; look for schema drift |
| Query timeout | Add `where timestamp > ago(...)` filter; check hot cache policy |

## Estimated Setup Time

| Step | Duration |
|------|----------|
| Create Eventhouse | 2 min |
| Create tables + mappings | 5 min |
| Set policies | 2 min |
| Configure Eventstream | 10 min |
| Verify ingestion | 5 min |
| Run queries | 5 min |
| **Total** | **~30 min** (SC-010) |
