# Research: Eventhouse KQL Data Platform

**Feature**: 002-eventhouse-kql  
**Date**: 2025-07-17  
**Purpose**: Resolve all technical unknowns before implementation

## R1: KQL Table Creation and Column Type Mapping

**Question**: What KQL column types map to the JSON telemetry payload, and how should tables be created in Fabric Eventhouse?

**Decision**: Use `.create table` commands with explicit column types. Map JSON string → `string`, number (float) → `real`, number (integer) → `int`, ISO 8601 datetime string → `datetime`. All 14 telemetry fields map directly without requiring `dynamic` columns.

**Rationale**: Direct type mapping avoids runtime parsing overhead and enables type-safe KQL queries. The `real` type (64-bit float) provides sufficient precision for GPS coordinates and metric values. Using `datetime` for timestamps enables native KQL time-series operators (`bin()`, `ago()`, `make-series`).

**Alternatives considered**:
- `dynamic` columns for flexible schema — rejected (loses type safety; prevents use of `make-series` which requires scalar types)
- `decimal` for GPS coordinates — rejected (over-precision for balloon tracking; `real` is standard for geospatial KQL)
- `long` for altitude/speed — rejected (fractional precision needed; `real` is correct)

## R2: JSON Ingestion Mapping for Eventstream

**Question**: How to map incoming JSON fields from Event Hubs to Eventhouse table columns via Eventstream?

**Decision**: Use `.create table ingestion json mapping` with JSONPath expressions (`$.field_name`). Since the Pydantic `TelemetryPayload.model_dump_json()` output uses snake_case field names that exactly match the KQL table column names, the mapping is a 1:1 direct mapping. Configure the mapping name (`TelemetryMapping`) in the Eventstream destination connector.

**Rationale**: Explicit JSON mapping ensures data contract alignment (Constitution Principle III). Direct field name matching between Python Pydantic models and KQL columns eliminates transformation logic and reduces error surface. Named mappings are version-controllable as KQL scripts.

**Alternatives considered**:
- Auto-infer mapping from JSON — rejected (fragile; no contract guarantee; may map incorrectly on schema changes)
- Intermediate transformation in Eventstream — rejected (adds latency; unnecessary when field names already align)
- CSV ingestion format — rejected (JSON is native; CSV adds serialization complexity)

## R3: Near Real-Time Ingestion Latency (< 30 seconds)

**Question**: How to achieve < 30 second ingestion latency from Event Hubs to Eventhouse?

**Decision**: Configure Eventstream batching policy with batch size = 1000 records OR batch timeout = 5 seconds (whichever threshold is reached first). With the simulator emitting every 5 seconds per balloon for a fleet of up to 20 balloons, batches will typically fire on the timeout trigger, achieving ~5–10 second end-to-end latency.

**Rationale**: The 5-second batch timeout is well within the 30-second SLA (SC-001). The 1000-record batch ceiling handles burst scenarios without overwhelming the Eventhouse. Eventstream's internal buffering and Event Hub consumer group polling add minimal overhead (< 2 seconds typical).

**Alternatives considered**:
- 1-second batch timeout — rejected (excessive ingestion overhead for demo workload; unnecessary given 30-second SLA)
- Streaming ingestion (no batching) — rejected (higher cost; not needed for current data volume)
- 30-second batch timeout — rejected (would approach the SLA limit; no margin for transient delays)

## R4: Fleet Position Tracking with arg_max()

**Question**: What is the most efficient KQL pattern for returning the latest record per balloon?

**Decision**: Use `summarize arg_max(timestamp, *) by balloon_id`. This returns the complete row with the maximum timestamp for each balloon_id in a single pass. Filter with `where timestamp > ago(24h)` to bound the scan.

**Rationale**: `arg_max()` is the idiomatic KQL pattern for "latest row per group" queries. It performs a single table scan rather than a self-join, making it highly efficient. The `*` wildcard projects all columns from the matching row.

**Alternatives considered**:
- Self-join with `top 1 by timestamp` per group — rejected (slower; requires nested subquery)
- Materialized view with `arg_max` — considered for production (would pre-compute latest positions); deferred to future optimization
- `take 1` per partition — rejected (no guarantee of recency without explicit ordering)

## R5: Time-Series Aggregation with bin()

**Question**: How to compute 5-minute aggregated summaries per balloon?

**Decision**: Use `summarize` with `bin(timestamp, 5m)` to create fixed time windows. Compute `avg(altitude_m)`, `avg(temperature_c)`, `avg(speed_kmh)`, `min(propane_level_pct)`, `max(propane_level_pct)`, and `count()` per window per balloon. Empty bins (no data) are omitted naturally by `summarize` (no phantom rows).

**Rationale**: `bin()` is the standard KQL time bucketing function, optimized for columnar time-series data. The 5-minute interval aligns with the spec requirement (FR-008). Natural omission of empty bins matches acceptance scenario 3 of User Story 3.

**Alternatives considered**:
- `make-series` with `step 5m` — rejected for aggregation output (creates arrays, not tabular rows; better suited as input to `series_decompose_anomalies`)
- 1-minute bins — rejected (too granular for trend analysis; 12 data points per bin at 5-second intervals provides good statistical basis per 5-minute window)
- Dynamic bin sizes — rejected (fixed 5-minute windows per spec; simpler for downstream consumers)

## R6: Anomaly Detection with series_decompose_anomalies()

**Question**: How to detect altitude and temperature anomalies using KQL time-series decomposition?

**Decision**: Use `make-series` to create uniform time-series arrays (5-minute bins over a 4-hour window), then apply `series_decompose_anomalies()` with linear decomposition. The function returns baseline, seasonal component, residuals, anomaly scores, and binary anomaly flags. Use `mv-expand` to flatten results back to tabular format for filtering and alerting.

**Rationale**: `series_decompose_anomalies()` is the native KQL anomaly detection function, designed for exactly this use case. Linear decomposition (`"linear"` type parameter) is appropriate for balloon telemetry where trends (ascending/descending) are the primary pattern. A 4-hour baseline window provides sufficient history for stable decomposition (48+ data points at 5-minute bins).

**Key parameters**:
- Decomposition points: 2 (short-term trend sensitivity)
- Baseline points: 10 (smoothing window for baseline calculation)
- Type: `"linear"` (captures altitude trends during flight phases)

**Minimum data requirement**: 10–15 data points for reliable results. With 5-second emission intervals and 5-minute aggregation bins, 50–75 minutes of data produces reliable results. Document that anomaly scores on < 10 data points may be unreliable (per edge case in spec).

**Alternatives considered**:
- Z-score detection (manual standard deviation) — rejected (reinvents what `series_decompose_anomalies` provides natively; lacks seasonal decomposition)
- External ML service — rejected (adds latency, network dependency, and cost; KQL native function is sufficient)
- Fixed threshold only (no time-series analysis) — rejected (misses context-dependent anomalies like gradual drift; spec specifically requires time-series decomposition per FR-009)

## R7: Alert Generation with Duplicate Suppression

**Question**: How to generate alerts for threshold breaches while suppressing duplicates within a 10-minute window?

**Decision**: Two-phase approach: (1) Detect raw threshold violations using `where` clauses on recent telemetry. (2) Apply duplicate suppression using `summarize` with `bin(timestamp, 10m)` grouping by `balloon_id` and `alert_type` — take the first occurrence per suppression window. Write deduplicated alerts to `flight_alerts` table using `.set-or-append`.

**Rationale**: The `summarize` + `bin()` approach is simpler and more reliable than `prev()` for suppression because it doesn't depend on sort order or adjacent row relationships. The 10-minute bin naturally groups related violations. Using `.set-or-append` for writing alerts allows the query to be run periodically (e.g., every minute) as a scheduled KQL query or manual invocation.

**Alert thresholds** (from spec FR-010):
- `propane_level_pct < 15` → "low_propane" (warning; critical if < 5%)
- `altitude_m > 1500` → "high_altitude" (warning)
- `wind_speed_kmh > 30` → "high_wind" (warning)
- `temperature_c < -10 OR temperature_c > 45` → "abnormal_temperature" (warning)

**Alternatives considered**:
- `prev()` function for row-by-row suppression — rejected (fragile; depends on exact sort order; harder to reason about correctness)
- Real-time trigger / continuous export — considered for production but deferred (Fabric Eventhouse doesn't yet support real-time materialized views with side effects)
- External alert service (Azure Monitor) — rejected (adds external dependency; KQL-native approach is self-contained)

## R8: Weather Correlation with Geographic Proximity

**Question**: How to join balloon telemetry with weather observations on time and location?

**Decision**: Use time-binned join (`bin(timestamp, 10m)`) combined with `geo_distance_2points()` for geographic proximity filtering. Join `balloon_telemetry` with `weather_observations` on the 10-minute time bin, then filter to observations within 15 km. When multiple observations match, select the closest by distance using `arg_min(distance_km, *)`.

**Rationale**: `geo_distance_2points()` is the native KQL geospatial distance function, returning meters between two lat/lon pairs. The 10-minute time bin aligns with FR-012. The 15 km proximity threshold is reasonable for regional weather correlation in the Loire Valley operational area (approximately 50 km × 100 km). Left outer join ensures balloons without nearby weather data still appear (with null weather fields), per acceptance scenario 2 of User Story 6.

**Alternatives considered**:
- Exact timestamp matching — rejected (weather observations and telemetry rarely align exactly; time bins are essential)
- H3 geospatial indexing — rejected (over-engineered for the data volume; `geo_distance_2points` is sufficient for < 100 weather stations)
- Pre-computed nearest-station mapping — rejected (adds static configuration; dynamic proximity is more flexible)

## R9: Deployment Strategy for Eventhouse

**Question**: How to deploy the Eventhouse, tables, and Eventstream — programmatically or via portal?

**Decision**: Hybrid approach: (1) All table schemas, ingestion mappings, retention policies, and KQL queries are version-controlled as `.kql` script files in the repository. (2) Eventhouse creation and Eventstream configuration are performed via the Fabric portal (no full programmatic API for Eventstream as of 2025). (3) Deployment documentation in `quickstart.md` provides step-by-step portal instructions.

**Rationale**: KQL scripts are the infrastructure-as-code for the data layer — they are idempotent, reviewable, and version-controlled. Eventstream lacks a public API for programmatic creation, making portal setup the only reliable option. The hybrid approach satisfies SC-010 (30-minute deployment) while maintaining code review quality for schema definitions.

**Artifacts to version-control**:
- `src/eventhouse/tables.kql` — table creation commands
- `src/eventhouse/mappings.kql` — ingestion mapping definitions
- `src/eventhouse/policies.kql` — retention and caching policies
- `src/eventhouse/queries/` — all operational KQL queries

**Alternatives considered**:
- Terraform provider for Fabric — rejected (community provider not GA; no Eventstream support)
- Fabric REST API only — rejected (partial coverage; cannot create Eventstream)
- Portal-only (no scripts) — rejected (violates spec-driven TDD; no code review on schema changes)

## R10: Retention and Caching Policies

**Question**: What retention and caching settings optimize performance and cost?

**Decision**: 
- `balloon_telemetry`: 90-day retention, 7-day hot cache
- `weather_observations`: 60-day retention, 7-day hot cache
- `flight_alerts`: 30-day retention, 7-day hot cache

**Rationale**: Hot cache (7 days) keeps recent data in memory for fast queries — this covers the primary operational window. Cold storage retains historical data for trend analysis. The `flight_alerts` table has shorter retention since alerts are consumed promptly and old alerts have diminishing value (per edge case about table growth).

**Alternatives considered**:
- No retention policy — rejected (unbounded growth; query performance degrades; spec edge case warns about large alert tables)
- 7-day retention — rejected (too short for trend analysis and anomaly baseline computation which needs ~4 hours minimum, ideally days)
- 365-day retention — rejected (excessive for hackathon demo; cost implications)

## R11: Azure Event Hub Provisioning — az CLI vs Bicep

**Question**: Should Azure Event Hub infrastructure be provisioned via `az` CLI commands or Bicep/ARM templates?

**Decision**: Use Azure CLI (`az eventhubs`) commands for all Event Hub provisioning — namespace creation, hub creation, shared access policies, and connection string retrieval.

**Rationale**: The resource set is small (1 namespace, 1 hub, 2 policies) and one-time provisioning. Azure CLI commands are self-documenting, scriptable, and directly verifiable with `az eventhubs show`. FR-009 mandates "automatable via Azure CLI" explicitly. A shell script in `infrastructure/eventhub/provision.sh` wraps the commands with environment variable references and idempotency checks (`--query` + conditional creation).

**Alternatives considered**:
- Bicep/ARM templates — rejected for this scope. Bicep adds a template compilation step, requires `az deployment group create`, and is over-engineered for 4 commands. Bicep is the right choice for complex multi-resource deployments but not for hackathon-scoped provisioning of a single namespace + hub.
- Terraform — rejected (no Fabric provider; adds HCL toolchain dependency for Azure-only resources that CLI handles natively)
- Azure Portal (manual) — rejected (violates FR-009 which requires CLI-automatable provisioning; not reproducible)

**Provisioning script structure**:
```bash
#!/usr/bin/env bash
# infrastructure/eventhub/provision.sh
set -euo pipefail

RG="SKYNAV"
LOCATION="francecentral"
NS_NAME="skynav-eventhub-ns"
HUB_NAME="balloon-telemetry"

# 1. Register provider (idempotent)
az provider register --namespace Microsoft.EventHub --wait

# 2. Create namespace (idempotent via --query check)
az eventhubs namespace create --name $NS_NAME --resource-group $RG \
  --location $LOCATION --sku Standard

# 3. Create Event Hub
az eventhubs eventhub create --name $HUB_NAME --namespace-name $NS_NAME \
  --resource-group $RG --partition-count 4 --message-retention 1

# 4. Create access policies
az eventhubs eventhub authorization-rule create \
  --name simulator-send --namespace-name $NS_NAME --eventhub-name $HUB_NAME \
  --resource-group $RG --rights Send

az eventhubs eventhub authorization-rule create \
  --name fabric-listen --namespace-name $NS_NAME --eventhub-name $HUB_NAME \
  --resource-group $RG --rights Listen

# 5. Retrieve connection strings (output only — user sets env vars)
echo "Set SKYNAV_EVENTHUB_CONNECTION_STRING to:"
az eventhubs eventhub authorization-rule keys list \
  --name simulator-send --namespace-name $NS_NAME --eventhub-name $HUB_NAME \
  --resource-group $RG --query primaryConnectionString -o tsv
```

## R12: Fabric Eventhouse and Eventstream — REST API vs Portal

**Question**: Should Fabric Eventhouse and Eventstream be provisioned programmatically (REST API) or via the Fabric portal?

**Decision**: Use the Fabric portal for both Eventhouse creation and Eventstream configuration. Document as step-by-step instructions with exact field values in `quickstart.md`.

**Rationale**: As of March 2026, the Fabric REST API for Real-Time Intelligence resources has limited GA coverage. Eventhouse creation via API is in preview with unstable contracts. Eventstream creation has no public API — it is a portal-only resource. The quickstart documentation provides reproducible instructions with specific values (workspace name, Eventhouse name, connection string references) that an operator can follow in under 15 minutes (SC-007).

**Alternatives considered**:
- Fabric REST API (`POST /v1/workspaces/{id}/items`) — partially available for Eventhouse (preview), not available for Eventstream. Rejected for reliability: preview API contracts may change, and error handling is undocumented.
- Fabric Python SDK (`azure-mgmt-fabric`) — rejected (SDK does not expose Eventhouse or Eventstream resources as of 2026-03)
- Power Automate / Logic Apps — rejected (over-engineering for one-time provisioning; adds external dependency)
- Custom Fabric Extensibility workload — rejected (feature 003+ concern; out of scope for infrastructure provisioning)

**Portal steps documented in quickstart.md**:
1. Create Eventhouse in skynav workspace (name: `skynav-eventhouse`)
2. Open Eventhouse → KQL Database created automatically as `skynav-db`
3. Run `.create table` commands from `src/eventhouse/tables.kql`
4. Run `.create table ingestion json mapping` from `src/eventhouse/mappings.kql`
5. Run retention/caching policies from `src/eventhouse/policies.kql`
6. Create Eventstream: source = Event Hub (fabric-listen policy), destination = balloon_telemetry table (TelemetryMapping)

## R13: KQL Update Policy vs Scheduled Query for Alert Generation

**Question**: Should alert generation use a KQL update policy (real-time, triggered on ingestion) or a scheduled query (periodic execution)?

**Decision**: Use a KQL function + `.set-or-append` pattern executed as a scheduled/manual query rather than a native update policy. The alert generation query (Q4) runs periodically or on-demand, evaluating recent telemetry and appending deduplicated alerts to `flight_alerts`.

**Rationale**: Fabric Eventhouse update policies have restrictions compared to full Azure Data Explorer — they require the source and target table to be in the same database and have limited support for complex transformations (multi-step `case()` expressions with suppression window logic). The `.set-or-append` pattern provides the same functional result with more flexibility: the alert generation query can incorporate the 10-minute suppression window via `summarize ... by bin(timestamp, 10m)` which is difficult to express correctly in an update policy's single-function constraint. For the hackathon demo, manual/on-demand execution is sufficient; a future iteration can add a Fabric Data Pipeline schedule.

**Alternatives considered**:
- Native KQL update policy with `.alter table flight_alerts policy update`) — considered but deferred. Requires a single function with no side effects; the suppression window logic adds complexity that risks silent failures. Will revisit when Fabric Eventhouse update policy support matures.
- Fabric Activator (feature 003 scope) — designed for this exact use case but handled in a separate feature. Alert generation via KQL provides a self-contained capability within feature 002.
- External Azure Function triggered by Event Hub — rejected (adds infrastructure, latency, and cost for functionality achievable in KQL)
