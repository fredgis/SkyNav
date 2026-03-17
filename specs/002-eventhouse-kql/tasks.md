# Tasks: Real-Time Intelligence Data Pipeline

**Feature**: 002-eventhouse-kql
**Generated**: 2026-03-16
**Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

## Summary

| Metric | Value |
|--------|-------|
| Total tasks | 30 |
| Phase 1 (Setup) | 2 tasks |
| Phase 2 (US1 — Event Hub Provisioning) | 4 tasks |
| Phase 3 (US2 — Eventhouse & KQL Tables) | 5 tasks |
| Phase 4 (US3 — Eventstream Pipeline) | 3 tasks |
| Phase 5 (US4 — Fleet Position Query) | 1 task |
| Phase 6 (US5 — Time-Series Aggregation) | 1 task |
| Phase 7 (US6 — Anomaly Detection) | 1 task |
| Phase 8 (US7 — Alert Generation) | 2 tasks |
| Phase 9 (US8 — Weather Correlation) | 1 task |
| Phase 10 (Polish & Validation) | 5 tasks |
| Phase 11 (E2E Validation) | 5 tasks |
| Parallel opportunities | T007–T009 (KQL schema files), T014–T019 (all query scripts) |

## MVP Scope

**User Stories 1–4** (all P1) form the minimum viable pipeline: Azure Event Hub provisioned, Eventhouse with tables + mappings, Eventstream flowing, fleet position query operational. This delivers the core "Where are my balloons right now?" capability end-to-end.

---

## Phase 1: Setup

> Goal: Create project directory structure for Eventhouse KQL scripts and infrastructure provisioning.

- [X] T001 Create directory structure: `src/eventhouse/queries/` for KQL query scripts and `infrastructure/eventhub/` for Azure CLI provisioning script, per plan.md project structure
- [X] T002 Create `src/eventhouse/README.md` documenting the KQL script catalog (tables, mappings, policies, queries), execution order for deployment, and instructions for running scripts in the Fabric Eventhouse Query Editor

---

## Phase 2: US1 — Azure Event Hub Provisioning (P1)

> Goal: Provision the Azure Event Hub namespace, hub, and access policies via `az` CLI so the IoT simulator has a telemetry endpoint and Fabric Eventstream has a data source.
>
> **Independent test**: Run `az eventhubs namespace show`, `az eventhubs eventhub show`, and `az eventhubs eventhub authorization-rule list` to verify all resources exist. Retrieve connection strings for both policies and confirm they connect.
>
> **Spec**: User Story 1 — Azure Event Hub Provisioning (P1)

- [X] T003 [US1] Create Azure CLI provisioning script `infrastructure/eventhub/provision.sh` that: (1) registers Microsoft.EventHub provider on subscription ME-MngEnvMCAP294737-frgisber-1 via `az provider register --namespace Microsoft.EventHub --wait`, (2) creates Event Hub namespace "skynav-eventhub-ns" (Standard SKU) in SKYNAV resource group (francecentral) via `az eventhubs namespace create`, (3) creates Event Hub "balloon-telemetry" with 4 partitions and 24h message retention via `az eventhubs eventhub create`. Script must use `set -euo pipefail`, reference configurable variables for subscription/resource group/region, and be idempotent (re-runnable without errors).
- [X] T004 [US1] Add shared access policy creation to `infrastructure/eventhub/provision.sh`: create "simulator-send" policy with Send-only permission and "fabric-listen" policy with Listen-only permission on the "balloon-telemetry" Event Hub via `az eventhubs eventhub authorization-rule create`. Each policy must have the minimum required permission scope (FR-004, FR-005).
- [X] T005 [US1] Add connection string retrieval section to `infrastructure/eventhub/provision.sh` that retrieves `SKYNAV_EVENTHUB_CONNECTION_STRING` (simulator-send policy) and `SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING` (fabric-listen policy) via `az eventhubs eventhub authorization-rule keys list --query primaryConnectionString -o tsv`, and prints export instructions. No secrets hardcoded in script (FR-010).
- [X] T006 [US1] Add verification section to `infrastructure/eventhub/provision.sh` that runs `az eventhubs namespace show`, `az eventhubs eventhub show`, and `az eventhubs eventhub authorization-rule list` to confirm all resources are provisioned, displays their status and properties (partition count, retention, policy permissions), and exits with clear success/failure message.

---

## Phase 3: US2 — Fabric Eventhouse & KQL Database Setup (P1)

> Goal: Create KQL tables, ingestion mapping, and retention policies as version-controlled `.kql` scripts, and document Fabric portal steps for Eventhouse/database creation.
>
> **Independent test**: Run `.show tables` in Eventhouse Query Editor to verify all 4 tables exist. Run `.show table balloon_telemetry ingestion json mapping` to verify TelemetryMapping has 14 field mappings. Run `.show table balloon_telemetry policy retention` to verify 90-day retention.
>
> **Spec**: User Story 2 — Fabric Eventhouse and KQL Database Setup (P1)

- [X] T007 [P] [US2] Create `src/eventhouse/tables.kql` with `.create table` commands for all 4 tables: `balloon_telemetry` (14 columns: balloon_id string, timestamp datetime, latitude real, longitude real, altitude_m real, heading_deg real, speed_kmh real, wind_speed_kmh real, wind_direction_deg real, temperature_c real, propane_level_pct real, passenger_count int, flight_phase string, pilot_name string), `weather_observations` (9 columns per data-model.md), `flight_alerts` (7 columns per data-model.md), `telemetry_dead_letter` (3 columns per data-model.md). Column names and types must exactly match contracts/kql-api.contract.md (FR-011, FR-012, FR-013, FR-014).
- [X] T008 [P] [US2] Create `src/eventhouse/mappings.kql` with `.create table balloon_telemetry ingestion json mapping "TelemetryMapping"` mapping all 14 JSON fields using `$.field_name` JSONPath expressions to table columns with explicit datatypes per contracts/kql-api.contract.md TelemetryMapping section. Field names must match `src/simulator/models.py` TelemetryPayload exactly — Constitution Principle III (FR-015).
- [X] T009 [P] [US2] Create `src/eventhouse/policies.kql` with retention and caching policy commands: `balloon_telemetry` 90d soft-delete / 7d hot cache, `weather_observations` 60d / 7d, `flight_alerts` 30d / 7d, `telemetry_dead_letter` 7d / 7d. Use `.alter-merge table policy retention softdelete = Xd recoverability = enabled` and `.alter table policy caching hot = 7d` syntax per research R10.
- [X] T010 [US2] Create `src/eventhouse/verify-schema.kql` with validation queries to confirm deployment: `.show tables`, `.show table balloon_telemetry schema`, `.show table balloon_telemetry ingestion json mapping`, `.show table balloon_telemetry policy retention`, `.show table balloon_telemetry policy caching` — one query per verification concern.
- [X] T011 [US2] Document Fabric portal steps in `specs/002-eventhouse-kql/quickstart.md` for Eventhouse creation: (1) navigate to "skynav" workspace, (2) create Eventhouse "skynav-eventhouse", (3) KQL database "skynav-db" is auto-created, (4) open Query Editor and paste+run `tables.kql`, then `mappings.kql`, then `policies.kql`, (5) run `verify-schema.kql` to confirm correct deployment (FR-006, FR-007).

---

## Phase 4: US3 — Eventstream Pipeline Configuration (P1)

> Goal: Configure the Fabric Eventstream that routes data from Azure Event Hub to Eventhouse, and verify end-to-end data flow.
>
> **Independent test**: Start IoT simulator, wait 60 seconds, run `balloon_telemetry | where timestamp > ago(5m) | count` — verify count is growing. Verify a sample record has all 14 fields populated with correct types.
>
> **Spec**: User Story 3 — Eventstream Pipeline Configuration (P1)

- [X] T012 [US3] Document Eventstream configuration steps in `specs/002-eventhouse-kql/quickstart.md`: create Eventstream "balloon-telemetry-stream" in skynav workspace, add Azure Event Hub source (fabric-listen connection string from `SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING`, balloon-telemetry hub, $Default consumer group, JSON format), add Eventhouse destination (skynav-eventhouse, balloon_telemetry table, TelemetryMapping, batch 1000 records / 5s timeout per research R3), configure error routing to telemetry_dead_letter table (FR-008, FR-016).
- [X] T013 [US3] Create `src/eventhouse/queries/verify-ingestion.kql` with queries to validate end-to-end ingestion: (1) `balloon_telemetry | where timestamp > ago(5m) | count` — record count, (2) `balloon_telemetry | where timestamp > ago(5m) | take 1 | project-keep *` — sample record with all 14 fields, (3) `balloon_telemetry | where timestamp > ago(5m) | distinct balloon_id` — active balloon list, (4) `balloon_telemetry | where timestamp > ago(5m) | extend latency = ingestion_time() - timestamp | summarize avg(latency), max(latency)` — ingestion latency check (<30s SLA).
- [ ] T014 [US3] Execute end-to-end ingestion validation ⚠️ MANUAL — requires Fabric Eventstream + running simulator: start IoT simulator → Eventstream running → wait 60 seconds → run verify-ingestion.kql → confirm records arriving, all 14 fields populated, latency < 30 seconds, balloon_id partitioning preserved (FR-016, acceptance scenarios 1–4).

---

## Phase 5: US4 — Fleet Position Tracking Query (P1)

> Goal: Provide a KQL query that returns the latest known position and status for every active balloon in the fleet.
>
> **Independent test**: With ≥3 balloons transmitting, run the query and verify exactly one row per balloon with the most recent timestamp. Verify a landed balloon still appears with its last known position.
>
> **Spec**: User Story 4 — Fleet Position Tracking Query (P1)

- [X] T015 [P] [US4] Create `src/eventhouse/queries/fleet-position.kql` implementing Q1 contract: `balloon_telemetry | where timestamp > ago(24h) | summarize arg_max(timestamp, *) by balloon_id` projecting balloon_id, timestamp, latitude, longitude, altitude_m, speed_kmh, heading_deg, flight_phase, pilot_name, propane_level_pct, temperature_c — ordered by balloon_id asc. Include header comment documenting output schema and <2s performance SLA for ≤20 balloons (FR-018, research R4).

---

## Phase 6: US5 — Time-Series Aggregations (P2)

> Goal: Provide a KQL query that summarizes telemetry into 5-minute bins with averages and min/max metrics per balloon.
>
> **Independent test**: With ≥30 minutes of data for a single balloon, run the query and verify 6 rows (one per 5-minute bin) with correctly computed avg altitude, avg temperature, avg speed, min/max propane, and record count. Empty bins must be omitted.
>
> **Spec**: User Story 5 — Time-Series Aggregations (P2)

- [X] T016 [P] [US5] Create `src/eventhouse/queries/time-series-agg.kql` implementing Q2 contract: parameterized with `datetime_start`, `datetime_end` variables, `balloon_telemetry | where timestamp between (datetime_start .. datetime_end) | summarize avg_altitude_m=avg(altitude_m), avg_temperature_c=avg(temperature_c), avg_speed_kmh=avg(speed_kmh), min_propane_pct=min(propane_level_pct), max_propane_pct=max(propane_level_pct), record_count=count() by balloon_id, bin(timestamp, 5m)` — ordered by balloon_id, timestamp. Include header comment with input parameters and output schema. Must meet <5s SLA for 1h window / 10 balloons (FR-019, research R5).

---

## Phase 7: US6 — Anomaly Detection on Altitude and Temperature (P2)

> Goal: Provide a KQL query that detects altitude and temperature anomalies using time-series decomposition.
>
> **Independent test**: Ingest data with a known anomalous event (e.g., emergency scenario with rapid altitude drop). Run the query and verify the anomalous balloon is flagged while normal flights are not. Verify output includes actual value, expected baseline, and anomaly score.
>
> **Spec**: User Story 6 — Anomaly Detection on Altitude and Temperature (P2)

- [X] T017 [P] [US6] Create `src/eventhouse/queries/anomaly-detection.kql` implementing Q3 contract: `make-series` with 5-minute step over 4-hour window on both altitude and temperature, apply `series_decompose_anomalies(series, 2, 10, "linear")` on each, `mv-expand` to tabular with explicit `to typeof()` casts, filter `where alt_anomaly == 1 or temp_anomaly == 1`, project balloon_id, timestamp, actual/expected values, anomaly scores, and severity (critical if `abs(score) > 2.5`, else warning). Include header comment noting minimum 10 data point requirement (FR-020, research R6).

---

## Phase 8: US7 — Automated Alert Generation (P2)

> Goal: Generate structured safety alerts when telemetry breaches operational thresholds, with 10-minute duplicate suppression.
>
> **Independent test**: Ingest telemetry where one balloon has propane <15% and another has altitude >1500m. Run the alert query and verify `flight_alerts` contains alerts for both conditions with correct severity, alert_type, and no duplicates within the suppression window.
>
> **Spec**: User Story 7 — Automated Alert Generation via KQL Update Policies (P2)

- [X] T018 [P] [US7] Create `src/eventhouse/update-policies.kql` with the alert evaluation function that detects threshold breaches: propane_level_pct <15 (warning) / <5 (critical) → low_propane, altitude_m >1500 → high_altitude (warning), wind_speed_kmh >30 → high_wind (warning), temperature_c <-10 or >45 → abnormal_temperature (warning). Define as a KQL stored function suitable for update policy binding on `balloon_telemetry` table (FR-017, FR-021).
- [X] T019 [P] [US7] Create `src/eventhouse/queries/alert-generation.kql` implementing Q4 contract: two-phase approach — (1) detect raw threshold violations in 1-hour lookback with `where` clauses for all 4 conditions including dual-severity propane, extend alert_type/severity/triggering_value — (2) deduplicate via `summarize` by balloon_id, alert_type, `bin(timestamp, 10m)`, extend alert_id via `new_guid()` and message via `strcat()` — project the 7-column `flight_alerts` schema. Include `.set-or-append flight_alerts <|` invocation syntax (FR-021, FR-022, FR-023, research R7).

---

## Phase 9: US8 — Weather Observation Correlation (P3)

> Goal: Provide a KQL query that joins balloon telemetry with weather observations on time and geographic proximity.
>
> **Independent test**: With both `balloon_telemetry` and `weather_observations` populated for overlapping time/location, run the query and verify joined records with weather fields populated. Verify a balloon with no nearby weather station appears with null weather fields (left outer join).
>
> **Spec**: User Story 8 — Weather Observation Correlation (P3)

- [X] T020 [P] [US8] Create `src/eventhouse/queries/weather-correlation.kql` implementing Q5 contract: parameterized with `datetime_start`, `datetime_end`, join `balloon_telemetry` with `weather_observations` using `bin(timestamp, 10m)` time bins, compute distance via `geo_distance_2points(latitude, longitude, latitude1, longitude1) / 1000.0`, filter by `distance_km < 15`, select nearest via `arg_min(distance_km, *)` per balloon per time bin, use `kind=leftouter` join to preserve balloons without weather data. Project balloon fields + weather_temp, weather_humidity, weather_pressure, weather_wind, distance_km (FR-024, FR-025, research R8).

---

## Phase 10: Polish & Cross-Cutting Concerns

> Goal: Operational monitoring, data contract verification, and documentation completeness.

- [X] T021 Create `src/eventhouse/queries/operational-health.kql` with operational monitoring queries: ingestion rate per minute over last hour, dead letter record count, alert volume by type and severity over last 24h, data freshness check (age of most recent record per balloon_id).
- [X] T022 Verify data contract alignment: confirm `balloon_telemetry` 14 columns in `tables.kql` match Python `TelemetryPayload` field names in `src/simulator/models.py` exactly — same names, compatible types (Constitution Principle III). Add alignment verification comment block at top of `tables.kql` documenting the cross-layer contract.
- [X] T023 Update `specs/002-eventhouse-kql/quickstart.md` with complete deployment runbook: ordered execution steps (1. provision.sh → 2. Fabric portal Eventhouse → 3. tables.kql → 4. mappings.kql → 5. policies.kql → 6. update-policies.kql → 7. Eventstream configuration → 8. verify-ingestion.kql), environment variable checklist (`SKYNAV_EVENTHUB_CONNECTION_STRING`, `SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING`, `SKYNAV_EVENTHUB_NAME`), troubleshooting section for common failures.
- [X] T024 [P] Security audit: scan all files in `src/eventhouse/` and `infrastructure/eventhub/` for hardcoded connection strings, keys, passwords, or credentials — verify zero matches — confirm all external connections reference `SKYNAV_*` environment variables (FR-010, Constitution Principle II).
- [X] T025 [P] Contract completeness check: cross-reference `specs/002-eventhouse-kql/contracts/kql-api.contract.md` against implemented `.kql` files — verify all 5 query contracts (Q1–Q5) fully implemented with matching input parameters, output column names/types, and KQL patterns.

---

## Phase 11: End-to-End Validation

> Goal: Validate the complete pipeline from simulator through Event Hub, Eventstream, Eventhouse, to all 5 query types.

- [X] T026 Create `src/eventhouse/queries/e2e-validation.kql` that exercises the full pipeline: (1) verify `balloon_telemetry` record count is growing, (2) verify all 14 fields are non-null on sample records, (3) execute fleet-position.kql and confirm one row per balloon, (4) execute time-series-agg.kql and confirm aggregated bins, (5) execute alert-generation.kql with `.set-or-append` and confirm alerts written to `flight_alerts`.
- [ ] T027 Performance validation ⚠️ MANUAL — requires live data flowing through Eventstream: run all 5 queries (fleet-position, time-series-agg, anomaly-detection, alert-generation, weather-correlation) against ≥1 hour of data from ≥3 balloons — confirm fleet position < 2 seconds, all others < 5 seconds (FR-018 SLA, FR-019 SLA).
- [ ] T028 Ingest sample weather observation records ⚠️ MANUAL — requires Eventhouse with tables deployed into `weather_observations` table for weather-correlation validation — at least 3 observations overlapping with balloon telemetry time range and Loire Valley coordinates (≈47.4°N, 0.7°E). Run weather-correlation.kql and confirm joined results.
- [ ] T029 Alert generation integration test ⚠️ MANUAL — requires running simulator + Eventstream: run IoT simulator with an emergency scenario (propane < 15%, altitude > 1500m) → run alert-generation.kql → verify alerts appear in `flight_alerts` with correct alert_type, severity, and triggering_metric_value → sustain breach for 20 minutes → re-run → verify duplicate suppression (≤2 alerts per 10-minute suppression window).
- [ ] T030 Validate quickstart.md end-to-end ⚠️ MANUAL — full walkthrough validation: follow `specs/002-eventhouse-kql/quickstart.md` deployment guide from a clean state — confirm complete pipeline (Event Hub + Eventhouse + Eventstream + queries) operational. Document any corrections needed.

---

## Dependencies

```text
Phase 1 (Setup)
  ├──▶ Phase 2 (US1: Event Hub Provisioning)  ──▶ Phase 4 (US3: Eventstream)
  └──▶ Phase 3 (US2: Eventhouse + KQL Tables) ──▶ Phase 4 (US3: Eventstream)
                                                     │
                                                     ▼
                                          ┌──▶ Phase 5  (US4: Fleet Position)   [P]
                                          ├──▶ Phase 6  (US5: Aggregation)      [P]
                                          ├──▶ Phase 7  (US6: Anomaly)          [P]
                                          ├──▶ Phase 8  (US7: Alerts)           [P]
                                          └──▶ Phase 9  (US8: Weather Corr.)    [P]
                                                     │
                                                     ▼
                                          Phase 10 (Polish) ──▶ Phase 11 (E2E Validation)
```

**Key dependency**: Phases 2 (US1) and 3 (US2) can execute in parallel — Event Hub provisioning and KQL script authoring are independent. Phase 4 (US3) requires both to be complete (Eventstream connects Event Hub to Eventhouse). Phases 5–9 (query scripts) can all be authored in parallel since they are independent `.kql` files; however they can only be *validated* after Phase 4 has live data flowing.

## Parallel Execution Examples

**Batch 1** (independent — no cross-dependencies):
- T003–T006 (US1: Event Hub provisioning script in `infrastructure/eventhub/`)
- T007, T008, T009 (US2: tables.kql, mappings.kql, policies.kql — different files)

**Batch 2** (after Phase 4 Eventstream is flowing):
- T015 (US4: fleet-position.kql)
- T016 (US5: time-series-agg.kql)
- T017 (US6: anomaly-detection.kql)
- T018, T019 (US7: update-policies.kql, alert-generation.kql)
- T020 (US8: weather-correlation.kql)

All 6 query files can be authored simultaneously since they target different files with no cross-file dependencies.

## Implementation Strategy

1. **MVP (P1 stories — T001–T015)**: Provisioned Event Hub + Eventhouse with tables + Eventstream flowing + fleet position query. Delivers "Where are my balloons right now?" end-to-end.
2. **Analytics (P2 stories — T016–T019)**: Adds time-series aggregation, anomaly detection, and automated alerts. Enables dashboard and AI agent analytical insights.
3. **Enrichment (P3 — T020)**: Adds weather correlation. Secondary analytical capability.
4. **Hardening (T021–T030)**: Operational monitoring, contract verification, security audit, performance validation, and end-to-end deployment testing.

- **Phase 2**: T002, T003, T004 — all three `.kql` files can be authored in parallel (different files)
- **Phase 3**: T005 → T006/T007/T008 (sequential deploy) → T009/T010/T011 (Eventstream) → T012 (validate)
- **Phases 4–7**: Query file creation (T013, T015, T017, T019) can all run in parallel — each is a different `.kql` file with no cross-dependencies
- **Phase 8**: T022 (test data) → T023 (query file) → T024 (validate) — sequential within story
- **Phase 9**: T025, T026, T027 can run in parallel; T028 is the final sequential validation

---

## Parallel Example: KQL Query Files

```text
# After US1 ingestion pipeline is operational, launch all query files in parallel:
Task T013: "Create fleet-position.kql in src/eventhouse/queries/fleet-position.kql"
Task T015: "Create time-series-aggregation.kql in src/eventhouse/queries/time-series-aggregation.kql"
Task T017: "Create anomaly-detection.kql in src/eventhouse/queries/anomaly-detection.kql"
Task T019: "Create alert-generation.kql in src/eventhouse/queries/alert-generation.kql"
Task T023: "Create weather-correlation.kql in src/eventhouse/queries/weather-correlation.kql"
```

## Parallel Example: Foundational Scripts

```text
# Launch all foundational KQL scripts in parallel:
Task T002: "Create tables.kql in src/eventhouse/tables.kql"
Task T003: "Create mappings.kql in src/eventhouse/mappings.kql"
Task T004: "Create policies.kql in src/eventhouse/policies.kql"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (create directories)
2. Complete Phase 2: Foundational (author tables.kql, mappings.kql, policies.kql)
3. Complete Phase 3: User Story 1 (deploy Eventhouse, configure Eventstream, verify ingestion)
4. **STOP and VALIDATE**: Query `balloon_telemetry` — confirm records arrive within 30 seconds with all 14 fields
5. Deploy/demo if ready — the ingestion pipeline is the foundational data path for the entire SkyNav platform

### Incremental Delivery

1. Setup + Foundational → KQL scripts authored and version-controlled
2. **US1 → Telemetry Ingestion** → Data flowing into Eventhouse (MVP! 🎯)
3. **US2 → Fleet Position** → Real-time fleet status query operational
4. **US3 → Time-Series Aggregation** → Trend analysis available
5. **US4 → Anomaly Detection** → Proactive safety monitoring
6. **US5 → Alert Generation** → Automated threshold breach alerts in `flight_alerts`
7. **US6 → Weather Correlation** → Enriched analytical capabilities
8. Polish → Security audit, performance validation, documentation completeness

### Parallel Team Strategy

With multiple developers after US1 (ingestion pipeline) is operational:

1. Team completes Setup + Foundational + US1 together (critical path)
2. Once data is flowing:
   - Developer A: US2 (Fleet Position) + US3 (Time-Series Aggregation) — both query-only
   - Developer B: US4 (Anomaly Detection) + US5 (Alert Generation) — both analytical
   - Developer C: US6 (Weather Correlation) — requires weather test data setup
3. All query scripts are independent `.kql` files — no merge conflicts

---

## Summary

| Metric | Value |
|--------|-------|
| **Total tasks** | 28 |
| **Phase 1 (Setup)** | 1 task |
| **Phase 2 (Foundational)** | 3 tasks (all parallelizable) |
| **Phase 3 (US1 — Ingestion)** | 8 tasks |
| **Phase 4 (US2 — Fleet Position)** | 2 tasks |
| **Phase 5 (US3 — Aggregation)** | 2 tasks |
| **Phase 6 (US4 — Anomaly)** | 2 tasks |
| **Phase 7 (US5 — Alerts)** | 3 tasks |
| **Phase 8 (US6 — Weather)** | 3 tasks |
| **Phase 9 (Polish)** | 4 tasks (3 parallelizable) |
| **Parallelizable tasks** | 10 (36%) |
| **Suggested MVP scope** | US1 only (Phases 1–3, 12 tasks) |
| **KQL files produced** | 8 (3 infrastructure + 5 queries) |

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps task to specific user story for traceability
- This is an infrastructure-as-code feature — no application runtime or test files
- Validation is performed by executing KQL queries against live Eventhouse
- All portal tasks (T005, T009–T011) follow `specs/002-eventhouse-kql/quickstart.md`
- Commit `.kql` scripts after each task; portal configurations are documented in quickstart.md
- Stop at any checkpoint to validate the story independently
- Avoid: hardcoded secrets, schema drift from `src/simulator/models.py`, queries without `where timestamp > ago(...)` filters
