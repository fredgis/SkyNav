# Tasks: IQ Ontology & Reference Data Infrastructure

**Input**: Design documents from `/specs/004-iq-ontology/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/iq-table-schemas.md ✅, quickstart.md ✅

**Tests**: Included — KQL validation queries serve as schema/integrity tests; PowerShell Pester tests for provisioning scripts (Constitution Principle I).

**Organization**: Tasks grouped by user story (5 stories: US1/US2 at P1, US3/US4 at P2, US5 at P3).

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5)
- All file paths relative to repository root

---

## Phase 1: Setup (Project Initialization)

**Purpose**: Create the directory skeleton for Eventhouse KQL scripts, ontology YAML, and provisioning scripts per plan.md project structure.

- [X] T001 Create directory structure: `src/eventhouse/tables/`, `src/eventhouse/seed/`, `src/eventhouse/enrichment/`, `src/eventhouse/validation/`, `src/ontology/entities/`, `src/provisioning/` per plan.md
- [X] T002 [P] Create `.env.template` at repo root with all required `SKYNAV_*` environment variables documented: `SKYNAV_FABRIC_WORKSPACE_ID`, `SKYNAV_FABRIC_DATABASE_ID`, `SKYNAV_FABRIC_TENANT_ID` (optional), `SKYNAV_FABRIC_CLIENT_ID` (optional), `SKYNAV_FABRIC_CLIENT_SECRET` (optional) per FR-019 and quickstart.md

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared PowerShell helper functions for Fabric REST API authentication and KQL command execution that ALL provisioning scripts depend on.

**⚠️ CRITICAL**: No provisioning script work (US5) can begin until this phase is complete.

- [X] T003 Create PowerShell helper module `src/provisioning/FabricHelpers.psm1` with: `Get-FabricAccessToken` function (interactive via `Connect-AzAccount` or service principal via `SKYNAV_FABRIC_CLIENT_ID`/`SECRET`/`TENANT_ID` env vars per research R3/R7), `Invoke-FabricKqlCommand` function (POST to `https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/kqlDatabases/{databaseId}/executeCommand` with Bearer token), `Invoke-FabricKqlQuery` function (POST to `.../executeQuery`), `Assert-EnvironmentVariables` function (validates `SKYNAV_FABRIC_WORKSPACE_ID` and `SKYNAV_FABRIC_DATABASE_ID` are set, fails with clear error listing missing vars per FR-020)

**Checkpoint**: Foundation ready — Fabric REST API helpers available for all provisioning scripts.

---

## Phase 3: User Story 1 — Reference Data Tables for Fleet Registry (Priority: P1) 🎯 MVP

**Goal**: A platform engineer provisions the 6 IQ ontology tables in Fabric Eventhouse using idempotent `.create-merge` statements. All tables have correct column names, types, and survive re-execution without data loss.

**Independent Test**: Run the table creation scripts against an empty Eventhouse database. Verify all 6 tables exist with correct column names and types. Re-run and verify no errors or data loss (idempotent).

### KQL Table Definitions for User Story 1

- [X] T004 [P] [US1] Create KQL table definition `src/eventhouse/tables/iq_sites.kql` using `.create-merge table iq_sites` with columns: site_id (string), site_name (string), latitude (real), longitude (real), elevation_m (real), site_type (string), runway_heading_deg (real), max_wind_knots (real), status (string) per FR-008 and contracts/iq-table-schemas.md
- [X] T005 [P] [US1] Create KQL table definition `src/eventhouse/tables/iq_balloons.kql` using `.create-merge table iq_balloons` with columns: balloon_id (string), balloon_name (string), model (string), manufacturer (string), envelope_volume_m3 (real), max_altitude_m (real), registration (string), status (string), home_site_id (string) per FR-005 and contracts/iq-table-schemas.md
- [X] T006 [P] [US1] Create KQL table definition `src/eventhouse/tables/iq_pilots.kql` using `.create-merge table iq_pilots` with columns: pilot_id (string), first_name (string), last_name (string), license_number (string), license_expiry (datetime), rating (string), phone (string), email (string), status (string) per FR-006 and contracts/iq-table-schemas.md
- [X] T007 [P] [US1] Create KQL table definition `src/eventhouse/tables/iq_pilot_balloon_certification.kql` using `.create-merge table iq_pilot_balloon_certification` with columns: pilot_id (string), balloon_id (string), certified_date (datetime), expiry_date (datetime), certification_type (string) per FR-007 and contracts/iq-table-schemas.md
- [X] T008 [P] [US1] Create KQL table definition `src/eventhouse/tables/iq_restricted_zones.kql` using `.create-merge table iq_restricted_zones` with columns: zone_id (string), zone_name (string), zone_type (string), center_latitude (real), center_longitude (real), radius_km (real), floor_ft (int), ceiling_ft (int), authority (string), active_from (datetime), active_to (datetime) per FR-009 and contracts/iq-table-schemas.md
- [X] T009 [P] [US1] Create KQL table definition `src/eventhouse/tables/iq_flights.kql` using `.create-merge table iq_flights` with columns: flight_id (string), balloon_id (string), pilot_id (string), launch_site_id (string), landing_site_id (string), planned_departure (datetime), actual_departure (datetime), actual_arrival (datetime), passengers (int), flight_status (string), notes (string) per FR-010 and contracts/iq-table-schemas.md

**Checkpoint**: 6 KQL `.create-merge` table scripts ready — each idempotent per FR-002, column names avoid reserved words per FR-003.

---

## Phase 4: User Story 2 — Realistic French Seed Data (Priority: P1)

**Goal**: A data analyst queries the IQ tables and finds realistic reference data representing a French hot air balloon operation in the Loire Valley region. Seed data loads in dependency order and is idempotent (skip-if-populated per research R2).

**Independent Test**: Run the seed data scripts after table creation. Query each table and verify rows exist with French names, Loire Valley coordinates (lat 47.0–47.8, lon 0.0–2.0), and valid foreign key references. Re-run and verify no duplicate rows.

### Seed Data Scripts for User Story 2

> **Load order enforced by FR-013 and research R8: sites → balloons → pilots → restricted_zones → certifications → flights**

- [X] T010 [US2] Create seed data script `src/eventhouse/seed/seed_sites.kql` with 7 Loire Valley sites per research R6 and data-model.md: Amboise — Château (lat 47.413, lon 0.985, elev 60m), Chenonceau (lat 47.325, lon 1.070, elev 55m), Chaumont-sur-Loire (lat 47.479, lon 1.182, elev 70m), Blois (lat 47.585, lon 1.330, elev 73m), Chinon (lat 47.167, lon 0.239, elev 40m), Villandry (lat 47.340, lon 0.514, elev 48m), Langeais (lat 47.325, lon 0.406, elev 42m). Use `.ingest inline` with site IDs S-001..S-007, site_type values (launch/landing/both), heading, max wind, status=active. Include guard comment for idempotent loading (count check in provisioning script per research R2)
- [X] T011 [US2] Create seed data script `src/eventhouse/seed/seed_balloons.kql` with 5 French-named balloons per research R6: "Le Roi Soleil" (Cameron A-210, B-001, F-HBAL, home S-001), "Château Volant" (Kubicek BB30Z, B-002, F-HCVO, home S-002), "Loire Majestique" (Ultramagic N-355, B-003, F-HLMJ, home S-003), "Vent de Loire" (Cameron A-180, B-004, F-HVDL, home S-004), "L'Aventure Tourangelle" (Lindstrand LBL 260A, B-005, F-HATG, home S-005). Include envelope_volume_m3, max_altitude_m, status=active for all. All home_site_ids must reference valid S-xxx from seed_sites
- [X] T012 [US2] Create seed data script `src/eventhouse/seed/seed_pilots.kql` with 5 French pilots per research R6: Marie Dubois (P-001, FRA-BPL-2019-0042, commercial), Jean-Pierre Moreau (P-002, FRA-BPL-2017-0128, commercial), Sophie Laurent (P-003, FRA-BPL-2021-0089, private), Pierre Martin (P-004, FRA-BPL-2015-0015, commercial), Isabelle Bernard (P-005, FRA-BPL-2020-0067, private). Include license_expiry dates (future), phone, email, status=active. Ensure all license_number values are unique per FR-006
- [X] T013 [P] [US2] Create seed data script `src/eventhouse/seed/seed_restricted_zones.kql` with 3 zones per research R6: Tours CTR (Z-001, CTR, lat 47.432, lon 0.727, radius 10km, floor 0ft, ceiling 2500ft, DGAC), Tours TMA (Z-002, TMA, lat 47.432, lon 0.727, radius 30km, floor 2500ft, ceiling 5500ft, DGAC), Chinon Military D (Z-003, D, lat 47.18, lon 0.28, radius 5km, floor 0ft, ceiling 4000ft, Armée de l'Air). Set active_from to past date, active_to to null for permanent zones per FR-012
- [X] T014 [US2] Create seed data script `src/eventhouse/seed/seed_certifications.kql` with 8 pilot-balloon certification rows per data-model.md: distribute certifications so each pilot is certified for 1–3 balloons and each balloon has at least 1 certified pilot. Use certification_type values (initial, renewal, type_rating), certified_date in past, expiry_date in future. All pilot_id references must exist in seed_pilots, all balloon_id references must exist in seed_balloons
- [X] T015 [US2] Create seed data script `src/eventhouse/seed/seed_flights.kql` with 6 flight records per data-model.md: mix of flight_status values (2 completed, 1 airborne, 2 scheduled, 1 cancelled). Airborne flight has null landing_site_id and null actual_arrival. Completed flights have all timestamps. Scheduled flights have planned_departure in future. All balloon_id, pilot_id, launch_site_id, landing_site_id references must be valid. Include passenger counts (2–8) and notes for at least 2 flights

**Checkpoint**: 34 seed rows loaded across 6 tables — all within Loire Valley bounds (SC-005), all foreign keys valid (SC-004), no duplicates on re-run (FR-014).

---

## Phase 5: User Story 3 — Fabric IQ Ontology for Natural Language Queries (Priority: P2)

**Goal**: 6 Fabric IQ ontology YAML entity definitions enable CopilotKit agent natural language queries against the IQ tables. Each entity includes properties, relationships, synonyms, and measures.

**Independent Test**: Parse each YAML file and verify it has required sections (entity, description, synonyms, properties, relationships). Verify the relationship graph covers all 6 tables and all foreign key columns from the data model.

### Ontology YAML Entity Definitions for User Story 3

- [X] T016 [P] [US3] Create ontology entity `src/ontology/entities/site.yaml` for iq_sites table: entity name "Site", description, synonyms (["launch site", "landing site", "location", "airfield", "base"]), properties mapping all 9 columns with types (site_id as primary_key), no foreign key relationships (sites are referenced by others), measures (count of active sites) per FR-015/FR-017 and research R4
- [X] T017 [P] [US3] Create ontology entity `src/ontology/entities/balloon.yaml` for iq_balloons table: entity name "Balloon", description, synonyms (["aircraft", "ship", "hot air balloon", "aerostat"]), properties mapping all 9 columns with types (balloon_id as primary_key), relationships (home_site → Site via home_site_id, many-to-many with Pilot via PilotBalloonCertification junction_entity), measures (count by status, average envelope volume) per FR-015/FR-016/FR-017
- [X] T018 [P] [US3] Create ontology entity `src/ontology/entities/pilot.yaml` for iq_pilots table: entity name "Pilot", description, synonyms (["aviator", "operator", "captain", "aeronaut"]), properties mapping all 9 columns with types (pilot_id as primary_key), relationships (many-to-many with Balloon via PilotBalloonCertification junction_entity), measures (count by rating) per FR-015/FR-016/FR-017
- [X] T019 [P] [US3] Create ontology entity `src/ontology/entities/pilot_balloon_certification.yaml` for iq_pilot_balloon_certification table: entity name "PilotBalloonCertification", description, synonyms (["certification", "license", "qualification", "type rating"]), properties mapping all 5 columns with types (composite key: pilot_id + balloon_id), relationships (pilot_id → Pilot, balloon_id → Balloon), measures (count of active certifications, expiring within 90 days) per FR-015/FR-016
- [X] T020 [P] [US3] Create ontology entity `src/ontology/entities/restricted_zone.yaml` for iq_restricted_zones table: entity name "RestrictedZone", description, synonyms (["airspace restriction", "no-fly zone", "controlled airspace", "danger zone", "prohibited area"]), properties mapping all 11 columns with types (zone_id as primary_key), no direct FK relationships (spatial join only), measures (count by zone_type, active zones) per FR-015/FR-017
- [X] T021 [P] [US3] Create ontology entity `src/ontology/entities/flight.yaml` for iq_flights table: entity name "Flight", description, synonyms (["trip", "sortie", "mission", "voyage"]), properties mapping all 11 columns with types (flight_id as primary_key), relationships (balloon_id → Balloon, pilot_id → Pilot, launch_site_id → Site as "launch site", landing_site_id → Site as "landing site"), measures (count by flight_status, total passengers, flights per pilot) per FR-015/FR-016/FR-017

**Checkpoint**: 6 ontology YAML files complete — all FK relationships mapped (FR-016), synonyms included (FR-017), valid YAML structure (SC-006).

---

## Phase 6: User Story 4 — Enrichment Query Verification (Priority: P2)

**Goal**: 5 enrichment queries join streaming `balloon_telemetry` with IQ reference tables. Each query returns correct enriched results against seeded data. Validation queries verify referential integrity across all tables.

**Independent Test**: Execute each enrichment query against the seeded Eventhouse database (requires balloon_telemetry data from spec 001 simulator). Verify each returns non-empty results with joined reference data columns per contracts/iq-table-schemas.md enrichment contracts.

### Enrichment Queries for User Story 4

- [X] T022 [P] [US4] Create enrichment query `src/eventhouse/enrichment/enrich-balloon.kql`: inner join `balloon_telemetry` → `iq_balloons` on `balloon_id`, output all telemetry columns plus balloon_name, model, manufacturer, status (as balloon_status) per enrichment contract in contracts/iq-table-schemas.md and research R5
- [X] T023 [P] [US4] Create enrichment query `src/eventhouse/enrichment/enrich-pilot.kql`: join `balloon_telemetry` → `iq_flights` (where flight_status == "airborne") on balloon_id, then join → `iq_pilots` on pilot_id. Output all telemetry columns plus first_name, last_name, license_number, rating per enrichment contract
- [X] T024 [P] [US4] Create enrichment query `src/eventhouse/enrichment/enrich-zones.kql`: cross-apply `balloon_telemetry` (latest per balloon) with `iq_restricted_zones` using `geo_distance_2points(latitude, longitude, center_latitude, center_longitude) < radius_km * 1000`. Output balloon_id, timestamp, lat, lon, altitude_m, zone_id, zone_name, zone_type, distance_m, floor_ft, ceiling_ft per enrichment contract and research R5
- [X] T025 [P] [US4] Create enrichment query `src/eventhouse/enrichment/enrich-sites.kql`: cross-apply `balloon_telemetry` (latest per balloon) with `iq_sites` using `geo_distance_2points()`, ordered by distance, top 3 nearest. Output balloon_id, timestamp, lat, lon, nearest_site_1_name, nearest_site_1_distance_km, nearest_site_2_name, nearest_site_2_distance_km, nearest_site_3_name, nearest_site_3_distance_km per enrichment contract
- [X] T026 [P] [US4] Create enrichment query `src/eventhouse/enrichment/enrich-flight.kql`: join `balloon_telemetry` → `iq_flights` (active) with nested joins to `iq_balloons`, `iq_pilots`, `iq_sites` (launch + landing). Output all telemetry columns plus flight_id, balloon_name, pilot_first_name, pilot_last_name, launch_site_name, landing_site_name, flight_status, passengers per enrichment contract

### Validation Queries for User Story 4

- [X] T027 [P] [US4] Create validation query `src/eventhouse/validation/validate_referential_integrity.kql` checking all 9 referential integrity rules from data-model.md: (1) iq_balloons.home_site_id exists in iq_sites, (2) certifications.pilot_id exists in iq_pilots, (3) certifications.balloon_id exists in iq_balloons, (4) flights.balloon_id exists in iq_balloons, (5) flights.pilot_id exists in iq_pilots, (6) flights.launch_site_id exists in iq_sites, (7) non-null flights.landing_site_id exists in iq_sites, (8) flights pilot-balloon pairs have valid certifications, (9) pilot license_numbers are unique. Output table of check_name, status (PASS/FAIL), violation_count per FR-021
- [X] T028 [P] [US4] Create validation query `src/eventhouse/validation/validate_seed_data.kql` verifying seed data quality: (1) each table has minimum expected row count (sites≥7, balloons≥5, pilots≥5, zones≥3, certs≥8, flights≥6), (2) all site coordinates within Loire Valley bounds (lat 47.0–47.8, lon 0.0–2.0 per SC-005), (3) at least one restricted zone is type CTR per FR-012, (4) balloon status values are valid enum members, (5) pilot license_expiry dates are in the future. Output table of check_name, status (PASS/FAIL), details

**Checkpoint**: 5 enrichment queries + 2 validation queries complete — all enrichment contracts satisfied (SC-007), integrity rules verified (SC-004/SC-009).

---

## Phase 7: User Story 5 — Automated Provisioning and Validation (Priority: P3)

**Goal**: A DevOps engineer runs a single PowerShell script to create all IQ tables, load seed data, and validate referential integrity in one idempotent operation. Scripts use `SKYNAV_*` env vars and report step-by-step progress.

**Independent Test**: Run `./src/provisioning/Provision-IQOntology.ps1` against a fresh Fabric workspace with valid env vars. Verify all tables created, seeded, and validation passes. Re-run and verify idempotent (no errors, same final state).

### Provisioning Scripts for User Story 5

- [X] T029 [US5] Create table creation module `src/provisioning/New-EventhouseTables.ps1`: import FabricHelpers.psm1, call Assert-EnvironmentVariables, execute each `.create-merge` KQL file from `src/eventhouse/tables/` in order (iq_sites, iq_balloons, iq_pilots, iq_pilot_balloon_certification, iq_restricted_zones, iq_flights) via Invoke-FabricKqlCommand, log success/failure per table with checkmark output format per quickstart.md, return summary object with table count and any errors
- [X] T030 [US5] Create seed data loader `src/provisioning/Import-SeedData.ps1`: import FabricHelpers.psm1, for each table check row count via `Invoke-FabricKqlQuery` ("TableName | count"), skip if already populated (idempotent per research R2), execute `.ingest inline` from corresponding `src/eventhouse/seed/seed_*.kql` file via Invoke-FabricKqlCommand, enforce dependency order per FR-013 (sites → balloons → pilots → restricted_zones → certifications → flights per research R8), log row counts per table with checkmark format
- [X] T031 [US5] Create validation runner `src/provisioning/Test-ReferentialIntegrity.ps1`: import FabricHelpers.psm1, execute `src/eventhouse/validation/validate_referential_integrity.kql` and `validate_seed_data.kql` via Invoke-FabricKqlQuery, parse results and report PASS/FAIL per check per quickstart.md output format, return non-zero exit code if any check fails (SC-009), log total violation count
- [X] T032 [US5] Create orchestrator script `src/provisioning/Provision-IQOntology.ps1`: import FabricHelpers.psm1, validate env vars first (fail fast with clear error per FR-020), execute three phases in order: `[1/3] Creating IQ tables...` → New-EventhouseTables.ps1, `[2/3] Loading seed data...` → Import-SeedData.ps1, `[3/3] Validating referential integrity...` → Test-ReferentialIntegrity.ps1. Output final summary line: "Provisioning complete. N tables, M seed rows, K integrity violations." per quickstart.md. Halt on phase failure with clear error. Target < 2 minutes end-to-end per SC-008
- [X] T033 [US5] Create Pester test file `src/provisioning/Provision-IQOntology.Tests.ps1` co-located per Constitution Principle IV: test Assert-EnvironmentVariables fails when SKYNAV_FABRIC_WORKSPACE_ID is missing, test Assert-EnvironmentVariables fails when SKYNAV_FABRIC_DATABASE_ID is missing, test New-EventhouseTables executes all 6 table scripts (mock Invoke-FabricKqlCommand), test Import-SeedData skips tables with existing data (mock count query returning >0), test Import-SeedData loads in correct dependency order, test Test-ReferentialIntegrity returns non-zero on violation, test Provision-IQOntology calls all 3 phases in correct order

**Checkpoint**: Full provisioning pipeline complete — single command creates, seeds, and validates (SC-001, SC-008, SC-010).

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Edge cases, documentation alignment, and final end-to-end verification across all user stories.

- [X] T034 [P] Add KQL comments to all table definition files in `src/eventhouse/tables/` documenting: table purpose, column constraints (enums, FK references, nullable columns), and spec requirement traceability (FR-xxx references)
- [X] T035 [P] Add KQL comments to all seed data files in `src/eventhouse/seed/` documenting: source of data (research R6), expected row count, dependency on other tables
- [X] T036 [P] Validate quickstart.md instructions end-to-end: verify env var setup, verify individual step commands work (`New-EventhouseTables.ps1`, `Import-SeedData.ps1`, `Test-ReferentialIntegrity.ps1`), verify full provisioning command, verify re-run idempotency per quickstart.md
- [X] T037 Run full provisioning validation against success criteria: verify 6 tables created with zero errors (SC-001), verify 3 consecutive re-runs without errors (SC-002), verify each table has minimum seed rows (SC-003), verify 100% FK integrity (SC-004), verify Loire Valley coordinate bounds (SC-005), verify all YAML files parse without errors (SC-006), verify provisioning completes in < 2 minutes (SC-008), verify integrity violation detection (SC-009), verify new team member can provision in < 5 minutes (SC-010)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: No dependency on Phase 1 — can start immediately (different artifacts)
- **US1 (Phase 3)**: Independent — KQL files have no runtime dependencies
- **US2 (Phase 4)**: Depends on US1 (seed data references table column names, load assumes tables exist)
- **US3 (Phase 5)**: Depends on US1 (ontology properties must map to actual table columns)
- **US4 (Phase 6)**: Depends on US1 + US2 (enrichment queries join against seeded tables)
- **US5 (Phase 7)**: Depends on Phase 2 + US1 + US2 + US4 (orchestrates all artifacts via Fabric REST API)
- **Polish (Phase 8)**: Depends on all prior phases being complete

### User Story Dependencies

- **US1 (P1)**: Independent — pure KQL schema files, no runtime dependencies
- **US2 (P1)**: Depends on US1 (seed data must match table schemas, loaded after table creation)
- **US3 (P2)**: Depends on US1 (ontology YAML properties map to table columns from US1)
- **US4 (P2)**: Depends on US1 + US2 (enrichment queries require tables and seed data)
- **US5 (P3)**: Depends on Phase 2 + US1 + US2 + US4 (provisioning scripts execute all prior artifacts)

### Parallel Opportunities

```
                Setup (Phase 1)
                     │
        ┌────────────┼────────────┐
        ▼            ▼            ▼
  Foundational    US1 (P1)     (can start
  (Phase 2)     ┌─T004─┐       in parallel)
        │       │ T005  │
        │       │ T006  │ ← All 6 table KQL
        │       │ T007  │   files are [P]
        │       │ T008  │
        │       └─T009─┘
        │            │
        │       ┌────┼──────────┐
        │       ▼    ▼          ▼
        │     US2  US3        US4
        │    (P1) (P2)       (P2)
        │   Seed  YAML    Enrichment
        │   data  entities  queries
        │    │       │         │
        │    │       │    Validation
        │    │       │    queries
        │    │       │         │
        ▼    ▼       ▼         ▼
        └──── US5 (P3) ───────┘
              Provisioning
              scripts + Pester
                     │
                     ▼
              Polish (Phase 8)
```

### MVP Scope

**MVP = Phase 1 + US1 + US2** (Setup + Table Definitions + Seed Data)

This delivers 6 KQL table scripts and 6 seed data scripts — the complete reference data layer that all downstream features depend on. The tables and data can be manually provisioned via the Fabric KQL Queryset before automation (US5) is built.

## Implementation Strategy

1. **Start with US1 (tables)** — all 6 KQL files can be written in parallel (T004–T009 are all [P])
2. **Then US2 (seed data)** — depends on table schemas being finalized; load-order matters (sites first)
3. **US3 (ontology) and US4 (enrichment) in parallel** — both depend on US1 but are independent of each other
4. **US5 (provisioning) last** — orchestrates everything, needs all artifacts ready
5. **Polish** — final validation pass against all success criteria

## Summary

| Metric | Value |
|--------|-------|
| **Total tasks** | 37 |
| **Phase 1 (Setup)** | 2 tasks |
| **Phase 2 (Foundational)** | 1 task |
| **Phase 3 (US1 — Tables)** | 6 tasks |
| **Phase 4 (US2 — Seed Data)** | 6 tasks |
| **Phase 5 (US3 — Ontology YAML)** | 6 tasks |
| **Phase 6 (US4 — Enrichment + Validation)** | 7 tasks |
| **Phase 7 (US5 — Provisioning)** | 5 tasks |
| **Phase 8 (Polish)** | 4 tasks |
| **Parallelizable tasks** | 22 (marked [P]) |
| **MVP scope** | T001–T002, T004–T015 (14 tasks) |
| **Independent test criteria** | 5 (one per user story) |
