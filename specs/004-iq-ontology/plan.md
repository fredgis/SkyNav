# Implementation Plan: IQ Ontology & Reference Data Infrastructure

**Branch**: `004-iq-ontology` | **Date**: 2026-03-17 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/004-iq-ontology/spec.md`

## Summary

Build the IQ (Intelligence Query) ontology reference data layer for the SkyNav platform using the Microsoft Fabric **Digital Twin Builder** (preview). The architecture uses a **dual-store pattern**:

- **Static/reference data** (Balloon, Pilot, Flight, Site, RestrictedZone) → **Lakehouse** `skynav_reference_data` with Delta tables loaded from CSV seed data. Bound to the ontology via `NonTimeSeries` DataBindings with `sourceType: LakehouseTable`.
- **Time-series telemetry** (Balloon telemetry, WeatherObservation) → **Eventhouse** KQL tables (`balloon_telemetry`, `weather_observations`). Bound via `TimeSeries` DataBindings with `sourceType: KustoTable` and `timestampColumnName`.

The ontology (`skynav_ontology`) is deployed via the Fabric REST API `updateDefinition` endpoint with 21 parts: 6 entity definitions, 7 DataBindings (Balloon has 2: one static, one telemetry), and 6 relationships. A PowerShell provisioning script handles idempotent deployment.

## Technical Context

**Language/Version**: KQL (Kusto Query Language), PowerShell 7+, CSV  
**Primary Dependencies**: Microsoft Fabric Digital Twin Builder (preview), Fabric REST API, Fabric Lakehouse, Fabric Eventhouse  
**Static Data Store**: Lakehouse `skynav_reference_data` (`c65fc27b-939e-44b9-9e61-f24576c95d15`) — 5 Delta tables (iq_balloons, iq_pilots, iq_flights, iq_sites, iq_restricted_zones)  
**Telemetry Store**: Eventhouse `skynav-eventhouse` — KQL tables (`balloon_telemetry`, `weather_observations`, `flight_alerts`)  
**Ontology Item**: `skynav_ontology` (`f1a3a830-ab56-4814-b70f-5c4b0ae29e6a`) — auto-creates a Graph and output Lakehouse  
**Testing**: KQL validation queries (referential integrity checks), PowerShell Pester tests for provisioning scripts  
**Target Platform**: Microsoft Fabric Real-Time Intelligence  
**Project Type**: Data platform infrastructure (ontology definition, seed data, provisioning automation)  
**Performance Goals**: Provisioning completes end-to-end in < 2 minutes (SC-008)  
**Constraints**: Idempotent operations only; no hardcoded secrets; seed data coordinates within Loire Valley bounds  
**Scale/Scope**: 5 Lakehouse tables + 2 Eventhouse tables, ~15 seed data rows total, 6 ontology entities, 7 DataBindings, 6 relationships

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Evidence |
|---|-----------|--------|----------|
| I | Spec-Driven TDD | ✅ PASS | Plan references spec.md written before implementation; KQL validation queries serve as "tests" that verify table schemas, seed data integrity, and enrichment query correctness |
| II | No Hardcoded Secrets | ✅ PASS | All Fabric workspace/database identifiers via `SKYNAV_*` env vars (FR-019); provisioning scripts validate env vars before execution (FR-020) |
| III | Data Contract Alignment | ✅ PASS | IQ table column names align with `balloon_telemetry` foreign keys (FR-022); ontology YAML entities map to KQL table schemas; enrichment queries join on aligned field names |
| IV | Co-located Tests | ✅ PASS | KQL validation queries live alongside table definitions; PowerShell Pester tests co-located with provisioning scripts |
| V | Strict Typing | ✅ PASS | KQL column types explicitly defined in `.create-merge` (string, real, int, datetime); YAML ontology properties include explicit type annotations |
| VI | Realistic Simulation | ✅ PASS | Seed data uses real Loire Valley geography (lat 47.0–47.8, lon 0.0–2.0), French operator/pilot names, actual airspace restrictions (Tours CTR) (FR-011, FR-012) |
| VII | Async-First | ⬜ N/A | No async I/O in this feature — KQL management commands and PowerShell scripts are synchronous by nature |

**Gate Result**: ALL APPLICABLE PRINCIPLES PASS — proceed to Phase 0.

## Project Structure

### Documentation (this feature)

```text
specs/004-iq-ontology/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   └── iq-table-schemas.md
├── checklists/
│   └── requirements.md  # Spec quality checklist (already exists)
└── tasks.md             # Phase 2 output (created by /speckit.tasks)
```

### Infrastructure (actual deployed files)

```text
infrastructure/iq-ontology/
├── deploy-ontology.ps1              # Ontology deployment via Fabric REST API
│                                    # Creates 6 entities, 7 DataBindings, 6 relationships
└── seed-data/                       # CSV seed data → Lakehouse Delta tables
    ├── iq_balloons.csv              # 3 balloons (Cameron, Ultramagic, Kubicek)
    ├── iq_pilots.csv                # 3 pilots (Blanchard, Duval, Lefèvre)
    ├── iq_flights.csv               # 3 active flights
    ├── iq_sites.csv                 # 3 sites (Amboise, Chenonceau, Chaumont)
    └── iq_restricted_zones.csv      # 2 zones (Tours CTR, Military Alpha)
```

### Data Flow Architecture

```text
┌─────────────────────────┐     ┌─────────────────────────────────┐
│  Lakehouse              │     │  Eventhouse                     │
│  skynav_reference_data  │     │  skynav-eventhouse               │
│                         │     │                                 │
│  iq_balloons (Delta)    │     │  balloon_telemetry (KQL)        │
│  iq_pilots (Delta)      │     │  weather_observations (KQL)     │
│  iq_flights (Delta)     │     │  flight_alerts (KQL)            │
│  iq_sites (Delta)       │     │                                 │
│  iq_restricted_zones    │     │                                 │
└────────┬────────────────┘     └────────┬────────────────────────┘
         │ NonTimeSeries                 │ TimeSeries
         │ (LakehouseTable)              │ (KustoTable)
         └──────────┬────────────────────┘
                    ▼
         ┌──────────────────┐
         │  skynav_ontology  │
         │  (Digital Twin    │
         │   Builder)        │
         │                   │
         │  6 entities       │
         │  7 DataBindings   │
         │  6 relationships  │
         └──────────────────┘
                    │
          auto-creates:
         ┌──────────┴──────────┐
         │  Graph + Lakehouse  │
         │  (materialized      │
         │   output layer)     │
         └─────────────────────┘
```

**Architecture Decision**: Digital Twin Builder requires static/reference data in a Fabric Lakehouse (not KQL). The ontology's auto-created Lakehouse is schemas-enabled output storage and cannot be used as input. A separate `skynav_reference_data` Lakehouse holds the source Delta tables. Telemetry data stays in Eventhouse for real-time KQL queries.

## Complexity Tracking

No violations detected — no entries required.
