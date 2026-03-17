# Implementation Plan: IQ Ontology & Reference Data Infrastructure

**Branch**: `004-iq-ontology` | **Date**: 2026-03-17 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/004-iq-ontology/spec.md`

## Summary

Build the IQ (Intelligence Query) ontology reference data layer for the SkyNav platform in Microsoft Fabric Eventhouse. This includes 6 KQL reference tables created with idempotent `.create-merge` statements, realistic French seed data representing Loire Valley balloon operations, 6 Fabric IQ ontology YAML entity definitions enabling natural language queries, 5 enrichment KQL queries bridging streaming telemetry to reference data, and PowerShell provisioning scripts using the Fabric REST API for automated deployment and validation.

## Technical Context

**Language/Version**: KQL (Kusto Query Language), PowerShell 7+, YAML  
**Primary Dependencies**: Microsoft Fabric Eventhouse (KQL Database), Fabric REST API, Fabric IQ Ontology  
**Storage**: Microsoft Fabric Eventhouse (6 reference tables + existing `balloon_telemetry`, `weather_observations`, `flight_alerts`)  
**Testing**: KQL validation queries (referential integrity checks), PowerShell Pester tests for provisioning scripts  
**Target Platform**: Microsoft Fabric Real-Time Intelligence  
**Project Type**: Data platform infrastructure (schema definitions, seed data, provisioning automation)  
**Performance Goals**: Provisioning completes end-to-end in < 2 minutes (SC-008)  
**Constraints**: Idempotent operations only (`.create-merge`); no hardcoded secrets (SKYNAV_* env vars); seed data coordinates within Loire Valley bounds  
**Scale/Scope**: 6 tables, ~30 seed data rows total, 6 ontology entities, 5 enrichment queries, 1 provisioning orchestrator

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

### Source Code (repository root)

```text
src/
├── eventhouse/
│   ├── tables/                      # KQL table definitions
│   │   ├── iq_balloons.kql
│   │   ├── iq_pilots.kql
│   │   ├── iq_pilot_balloon_certification.kql
│   │   ├── iq_sites.kql
│   │   ├── iq_restricted_zones.kql
│   │   └── iq_flights.kql
│   ├── seed/                        # Seed data ingestion scripts
│   │   ├── seed_sites.kql
│   │   ├── seed_balloons.kql
│   │   ├── seed_pilots.kql
│   │   ├── seed_certifications.kql
│   │   ├── seed_restricted_zones.kql
│   │   └── seed_flights.kql
│   ├── enrichment/                  # Enrichment queries (spec 003 integration)
│   │   ├── enrich-balloon.kql
│   │   ├── enrich-pilot.kql
│   │   ├── enrich-zones.kql
│   │   ├── enrich-sites.kql
│   │   └── enrich-flight.kql
│   └── validation/                  # Referential integrity checks
│       ├── validate_referential_integrity.kql
│       └── validate_seed_data.kql
├── ontology/
│   └── entities/                    # Fabric IQ ontology YAML
│       ├── balloon.yaml
│       ├── pilot.yaml
│       ├── pilot_balloon_certification.yaml
│       ├── site.yaml
│       ├── restricted_zone.yaml
│       └── flight.yaml
└── provisioning/
    ├── Provision-IQOntology.ps1     # Orchestrator script
    ├── New-EventhouseTables.ps1     # Table creation module
    ├── Import-SeedData.ps1          # Seed data loader
    ├── Test-ReferentialIntegrity.ps1 # Validation runner
    └── Provision-IQOntology.Tests.ps1 # Pester tests (co-located)
```

**Structure Decision**: Infrastructure-oriented layout separating concerns by artifact type (KQL schemas, seed data, enrichment queries, ontology YAML, provisioning scripts). Tables, seeds, and validation are under `src/eventhouse/` to co-locate with the existing Eventhouse domain. Ontology YAML under `src/ontology/` for Fabric IQ integration. PowerShell provisioning scripts under `src/provisioning/` with co-located Pester tests (Constitution Principle IV).

## Complexity Tracking

No violations detected — no entries required.
