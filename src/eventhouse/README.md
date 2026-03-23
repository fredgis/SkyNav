# SkyNav Eventhouse KQL Script Catalog

KQL scripts for the SkyNav Real-Time Intelligence data platform running on Microsoft Fabric Eventhouse.

## Tables

| Table | Description | Retention | Hot Cache |
|-------|-------------|-----------|-----------|
| `balloon_telemetry` | Primary telemetry from IoT simulator (14 columns) | 90 days | 7 days |
| `weather_observations` | Regional weather data for correlation (9 columns) | 60 days | 7 days |
| `flight_alerts` | System-generated safety alerts (7 columns) | 30 days | 7 days |
| `telemetry_dead_letter` | Malformed records from ingestion failures (3 columns) | 7 days | 7 days |

## Ingestion Mapping

| Mapping | Source | Target Table | Fields |
|---------|--------|-------------|--------|
| `TelemetryMapping` | JSON via Event Hub → Eventstream | `balloon_telemetry` | 14 JSONPath mappings |

## Script Catalog

### Schema & Infrastructure (run in order)

| # | Script | Purpose |
|---|--------|---------|
| 1 | `tables.kql` | `.create table` commands for all 4 tables |
| 2 | `mappings.kql` | `.create table ingestion json mapping` for TelemetryMapping |
| 3 | `policies.kql` | Retention and caching policies for all tables |
| 4 | `update-policies.kql` | Alert evaluation function for update policy binding |
| 5 | `verify-schema.kql` | Validation queries to confirm deployment |

### Query Library

| Script | Contract | Description |
|--------|----------|-------------|
| `queries/fleet-position.kql` | Q1 | Latest position per balloon (`arg_max`) |
| `queries/time-series-agg.kql` | Q2 | 5-minute bin aggregations |
| `queries/anomaly-detection.kql` | Q3 | `series_decompose_anomalies` on altitude/temp |
| `queries/alert-generation.kql` | Q4 | Threshold alerts with 10-min duplicate suppression |
| `queries/weather-correlation.kql` | Q5 | Telemetry ↔ weather join on time + proximity |
| `queries/verify-ingestion.kql` | — | End-to-end ingestion validation |
| `queries/operational-health.kql` | — | Operational monitoring queries |
| `queries/e2e-validation.kql` | — | Full pipeline validation |

## Deployment Order

1. **Azure Event Hub**: Run `infrastructure/eventhub/provision.sh`
2. **Fabric Eventhouse**: Create via portal (see `specs/002-eventhouse-kql/quickstart.md`)
3. **KQL Tables**: Run `tables.kql` in Eventhouse Query Editor
4. **Mappings**: Run `mappings.kql`
5. **Policies**: Run `policies.kql`
6. **Update Policies**: Run `update-policies.kql`
7. **Eventstream**: Configure via portal (see quickstart.md)
8. **Verify**: Run `verify-schema.kql` then `queries/verify-ingestion.kql`

## Data Contract Alignment

Column names in `balloon_telemetry` match the Python `TelemetryPayload` Pydantic model (`src/simulator/models.py`) exactly — Constitution Principle III. Schema changes must be propagated to all layers (Python, KQL, TypeScript, React, Fabric IQ) in the same PR.

## Environment Variables

| Variable | Purpose |
|----------|---------|
| `SKYNAV_EVENTHUB_CONNECTION_STRING` | Event Hub connection (simulator-send policy, Send permission) |
| `SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING` | Event Hub connection (fabric-listen policy, Listen permission) |
| `SKYNAV_EVENTHUB_NAME` | Event Hub entity name (`balloon-telemetry`) |
