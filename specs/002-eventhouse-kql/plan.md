# Implementation Plan: Real-Time Intelligence Data Pipeline

**Branch**: `002-eventhouse-kql` | **Date**: 2026-03-16 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/002-eventhouse-kql/spec.md`

## Summary

Provision the end-to-end Real-Time Intelligence data pipeline for SkyNav: Azure Event Hub infrastructure (namespace, hub, access policies) via `az` CLI, Fabric Eventhouse with KQL database and 3 tables (`balloon_telemetry`, `weather_observations`, `flight_alerts`), JSON ingestion mapping aligned with the Python IoT simulator `TelemetryPayload` contract, Eventstream pipeline bridging Event Hub to Eventhouse, KQL update policies for automated alert generation, and a query library covering fleet tracking, time-series aggregations, anomaly detection, and weather correlation. All table schemas, mappings, policies, and queries are version-controlled as `.kql` script files. Azure resources are provisioned via `az` CLI; Fabric resources (Eventhouse, Eventstream) are provisioned via the Fabric portal with step-by-step documentation.

## Technical Context

**Language/Version**: KQL (Kusto Query Language) for Eventhouse; Azure CLI 2.x for infrastructure provisioning; Bash/PowerShell for automation scripts  
**Primary Dependencies**: Azure Event Hubs (Standard SKU), Microsoft Fabric Real-Time Intelligence (Eventhouse, Eventstream), Azure CLI (`az eventhubs`)  
**Storage**: Fabric Eventhouse (KQL database `skynav-db`) — columnar time-series store with hot/cold tiering  
**Testing**: KQL queries validated via Eventhouse Query Editor; end-to-end verified by running IoT simulator and querying ingested data; provisioning verified via `az` CLI show/list commands  
**Target Platform**: Azure (francecentral region), Microsoft Fabric (skynav workspace)  
**Project Type**: Infrastructure-as-code + data platform (KQL scripts + CLI provisioning)  
**Performance Goals**: < 30s ingestion latency (Event Hub → queryable in Eventhouse); < 2s fleet position query; < 5s aggregation/anomaly queries for 1h window, 10 balloons  
**Constraints**: Near real-time ingestion; no hardcoded secrets; data contract alignment with upstream Python simulator; alert duplicate suppression within 10-minute windows  
**Scale/Scope**: Up to 20 balloons × 720 records/hour/balloon ≈ 14,400 records/hour; 90-day telemetry retention; 30-day alert retention

### Infrastructure Context

| Resource | Value |
|----------|-------|
| Azure subscription | ME-MngEnvMCAP294737-frgisber-1 |
| Resource group | SKYNAV (francecentral) |
| Fabric workspace | skynav |
| User | flthibau@MngEnvMCAP294737.onmicrosoft.com |
| Event Hub namespace | skynav-eventhub-ns (Standard SKU) |
| Event Hub | balloon-telemetry (4 partitions, 24h retention) |
| Eventhouse | skynav-eventhouse |
| KQL database | skynav-db |

### Infrastructure Provisioning Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Azure Event Hub provisioning | **Azure CLI (`az`)** | Fully automatable, scriptable, idempotent. FR-009 mandates no portal-only steps for Azure resources. Bicep rejected: adds IaC layer complexity for a small resource set (namespace + hub + 2 policies). |
| Fabric Eventhouse creation | **Fabric Portal (manual)** | No GA public API for Eventhouse creation as of 2026-03. Fabric REST API has partial coverage but Eventhouse creation is not reliably supported. Documented as step-by-step portal instructions in quickstart.md. |
| Fabric Eventstream configuration | **Fabric Portal (manual)** | No public API for Eventstream creation/configuration. Portal setup is documented with screenshots and connection string references. |
| KQL table/mapping/policy creation | **KQL management commands** (`.create table`, `.create table ingestion json mapping`) | Version-controlled `.kql` scripts run in Eventhouse Query Editor. Idempotent, reviewable, diffable. This is the infrastructure-as-code for the data layer. |
| KQL query library | **Version-controlled `.kql` files** | Stored in `src/eventhouse/queries/`. Enables code review per constitution governance rules. |
| Secret management | **Environment variables** (`SKYNAV_*` prefix) | FR-010 + Constitution Principle II. Connection strings never in scripts or committed files. |

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Design Check

| Principle | Status | Evidence |
|-----------|--------|----------|
| **I. Spec-Driven TDD** | ✅ PASS | Feature spec written before implementation. KQL queries serve as testable artifacts — each has defined inputs, expected outputs, and performance SLAs. Acceptance scenarios define pass/fail criteria. TDD adaptation: KQL queries are validated by running against known data sets; "red" = query returns wrong results on test data, "green" = query returns expected results. |
| **II. No Hardcoded Secrets** | ✅ PASS | FR-010 requires `SKYNAV_*` environment variables for all connection strings. Provisioning scripts reference env vars, not inline values. SC-016 validates zero hardcoded secrets. |
| **III. Data Contract Alignment** | ✅ PASS | FR-014 requires exact field name match between Pydantic model and KQL columns. Contracts doc maps all 14 fields 1:1 between Python, KQL, TypeScript, and Fabric IQ layers. |
| **IV. Co-located Tests** | ✅ PASS (adapted) | KQL scripts and queries are co-located in `src/eventhouse/`. Validation queries (`.show table`, ingestion verification) live alongside table definitions. Integration testing uses the IoT simulator as the test data producer. |
| **V. Strict Typing** | ✅ PASS | KQL columns use explicit types (`string`, `datetime`, `real`, `int`). No `dynamic` columns. JSON ingestion mapping specifies datatypes for every field. |
| **VI. Realistic Simulation** | ✅ N/A | Upstream concern (feature 001). This feature consumes the simulator output — does not generate it. |
| **VII. Async-First** | ✅ N/A | KQL queries and management commands are synchronous operations in the Eventhouse engine. Eventstream handles async data flow natively. No custom async code is written in this feature. |

**Gate result**: ✅ ALL PASS — proceed to Phase 0 research.

### Post-Design Check

| Principle | Status | Verification |
|-----------|--------|--------------|
| **I. Spec-Driven TDD** | ✅ PASS | All 5 query contracts (Q1–Q5) have defined inputs, outputs, and performance SLAs. Alert generation (Q4) has suppression window verification. Acceptance scenarios from spec map directly to validatable queries. |
| **II. No Hardcoded Secrets** | ✅ PASS | Provisioning script uses `$SKYNAV_EVENTHUB_CONNECTION_STRING`. Quickstart references env vars. No connection strings, keys, or tokens appear in any KQL script, mapping, or query file. |
| **III. Data Contract Alignment** | ✅ PASS | `balloon_telemetry` 14 columns match `TelemetryPayload` Pydantic fields exactly. Field alignment table in contracts doc maps Python ↔ KQL ↔ TypeScript. `flight_alerts` and `weather_observations` schemas defined as cross-layer contracts. |
| **IV. Co-located Tests** | ✅ PASS | Validation queries stored in `src/eventhouse/queries/`. Integration test uses IoT simulator → Event Hub → Eventhouse → query verification chain. |
| **V. Strict Typing** | ✅ PASS | All KQL columns explicitly typed. No `dynamic` type used. `TelemetryMapping` specifies datatypes for all 14 JSON paths. |

**Post-design gate result**: ✅ ALL PASS.

## Project Structure

### Documentation (this feature)

```text
specs/002-eventhouse-kql/
├── plan.md                        # This file
├── research.md                    # Phase 0: technical decisions and alternatives
├── data-model.md                  # Phase 1: entity schemas and relationships
├── quickstart.md                  # Phase 1: step-by-step deployment guide
├── contracts/
│   └── kql-api.contract.md        # Phase 1: KQL table schemas, mappings, query contracts
├── checklists/
│   └── requirements.md            # Requirements traceability
└── tasks.md                       # Phase 2 output (NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
└── eventhouse/
    ├── tables.kql                 # .create table commands (4 tables)
    ├── mappings.kql               # .create table ingestion json mapping
    ├── policies.kql               # Retention + caching policies
    ├── update-policies.kql        # Alert generation update policy functions
    └── queries/
        ├── fleet-position.kql     # Q1: Latest position per balloon (arg_max)
        ├── time-series-agg.kql    # Q2: 5-minute bin aggregations
        ├── anomaly-detection.kql  # Q3: series_decompose_anomalies on altitude/temp
        ├── alert-generation.kql   # Q4: Threshold alerts with duplicate suppression
        └── weather-correlation.kql # Q5: Telemetry ↔ weather join on time+proximity

infrastructure/
└── eventhub/
    └── provision.sh               # Azure CLI provisioning script (Event Hub namespace, hub, policies)
```

**Structure Decision**: Infrastructure provisioning (Azure CLI) is separated into `infrastructure/eventhub/` since it is a one-time setup script. KQL artifacts live in `src/eventhouse/` as the version-controlled data platform code. This mirrors the hybrid provisioning approach: CLI-automated Azure resources + version-controlled KQL scripts + portal-documented Fabric resources.

## Complexity Tracking

No constitution violations. All principles pass without justification needed.
