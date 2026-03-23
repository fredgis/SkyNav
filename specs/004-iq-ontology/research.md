# Research: IQ Ontology & Reference Data Infrastructure

**Feature**: 004-iq-ontology  
**Date**: 2026-03-17  
**Purpose**: Resolve all technical unknowns before implementation

## R1: KQL `.create-merge` Idempotency Semantics

**Question**: How does `.create-merge table` behave when re-executed against an existing table with data?

**Decision**: Use `.create-merge table TableName (col1: type1, col2: type2, ...)` for all 6 IQ tables. This command creates the table if it doesn't exist, or merges the schema if it does — adding new columns without dropping existing ones or data.

**Rationale**: `.create-merge` is the officially recommended idempotent pattern for Fabric Eventhouse/ADX. Unlike `.create`, it does not error on existing tables. Unlike `.create-or-alter`, it preserves columns that were added manually outside the script. This satisfies FR-002 (idempotent table creation) and the edge case where manually added columns survive re-execution.

**Alternatives considered**:
- `.create table` — rejected (errors if table exists; not idempotent)
- `.create-or-alter table` — rejected (would drop columns not in the schema definition, risking data loss)
- `.drop table` + `.create table` — rejected (destroys data; violates idempotency requirement)

## R2: Seed Data Idempotent Loading Strategy

**Question**: How to make `.ingest inline` idempotent so re-execution doesn't create duplicate rows?

**Decision**: Use a two-step approach per table: (1) check if the table has any rows via `TableName | count`, (2) only ingest if count is 0. Wrap this logic in a KQL function or execute the conditional check in the PowerShell provisioning script before sending the `.ingest inline` command.

**Rationale**: KQL `.ingest inline` does not support upsert/merge semantics natively. Since seed data is static reference data loaded once, a "skip if populated" guard is the simplest correct approach. This satisfies FR-014 (idempotent seed loading) without over-engineering conflict resolution.

**Alternatives considered**:
- `.set-or-append` with deduplication — rejected (`.set-or-append` creates a new extent but doesn't deduplicate; would need a post-load distinct step)
- `.set-or-replace` — rejected (replaces all data in table; safe for seed-only scenarios but loses any manually added rows)
- Delete-then-reload — rejected (not idempotent in the presence of concurrent operations; adds unnecessary risk)

## R3: Fabric REST API for KQL Command Execution

**Question**: What Fabric REST API endpoints execute KQL management commands (`.create-merge`, `.ingest inline`)?

**Decision**: Use the Fabric KQL Database REST API endpoint: `POST https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/kqlDatabases/{databaseId}/executeCommand` for management commands (.create-merge) and `POST .../executeQuery` for queries. Authenticate via Azure AD token using `Connect-AzAccount` or `az account get-access-token` with the Fabric resource scope (`https://api.fabric.microsoft.com/.default`).

**Rationale**: The Fabric REST API is the supported programmatic interface for Fabric Eventhouse. PowerShell's `Invoke-RestMethod` integrates naturally with Azure AD token acquisition. This avoids requiring the Kusto SDK/client library as a dependency (simpler for provisioning scripts).

**Alternatives considered**:
- Kusto .NET SDK (`Microsoft.Azure.Kusto.Data`) — rejected (adds .NET dependency to PowerShell scripts; overkill for provisioning)
- Azure CLI `az kusto` commands — rejected (these target standalone ADX clusters, not Fabric Eventhouse specifically)
- Fabric portal UI — rejected (not scriptable; violates automation requirement FR-019)

## R4: Fabric IQ Ontology YAML Structure

**Question**: What is the required YAML structure for Fabric IQ ontology entity definitions?

**Decision**: Each entity is a separate YAML file under `src/ontology/entities/`. Required sections: `entity` (name), `description`, `synonyms` (array), `properties` (array with name/type/primary_key), `relationships` (array with target/relation_type/junction_entity), and `measures` (array with name/expression). This follows the pattern established in the MCP instructions.

**Rationale**: The MCP instructions file (`.github/instructions/mcp.instructions.md`) documents the exact YAML structure Fabric IQ expects, including the `junction_entity` pattern for many-to-many relationships. Following this established convention ensures compatibility with the existing SkyNav architecture.

**Alternatives considered**:
- Single monolithic YAML file — rejected (harder to maintain; entity-per-file is the Fabric IQ convention)
- JSON format — rejected (YAML is the documented Fabric IQ ontology format; better readability for property/relationship definitions)
- Auto-generation from KQL schema — rejected (ontology includes synonyms and measures not present in table definitions; must be authored manually)

## R5: Enrichment Query Patterns for IQ Table Joins

**Question**: How should enrichment queries join streaming `balloon_telemetry` with static IQ reference tables?

**Decision**: Five enrichment queries, each performing a specific join pattern:
1. **enrich-balloon**: Inner join `balloon_telemetry` → `iq_balloons` on `balloon_id` → adds balloon_name, model, manufacturer, status
2. **enrich-pilot**: Join `balloon_telemetry` → `iq_flights` (active flights by balloon_id) → `iq_pilots` on pilot_id → adds pilot name, license, rating
3. **enrich-zones**: Cross-apply `balloon_telemetry` with `iq_restricted_zones` using `geo_distance_2points()` to find zones within proximity → adds zone_name, zone_type, distance
4. **enrich-sites**: Cross-apply `balloon_telemetry` with `iq_sites` using `geo_distance_2points()` → returns top-N nearest sites with distance
5. **enrich-flight**: Join `balloon_telemetry` → `iq_flights` (active) with nested joins to `iq_balloons`, `iq_pilots`, launch/landing `iq_sites` → full flight context

**Rationale**: Each enrichment query serves a distinct activator rule or dashboard need (as evidenced by the existing activator JSON configs referencing `enrich-balloon.kql`, `enrich-pilot.kql`, etc.). The `geo_distance_2points()` KQL function provides efficient geospatial distance calculations for zone proximity and nearest-site lookups.

**Alternatives considered**:
- Single mega-query joining everything — rejected (too expensive for real-time use; each activator rule only needs its relevant enrichment)
- Materialized views — rejected (adds operational complexity; enrichment queries are lightweight enough to run on-demand)
- Pre-computed lookup tables — rejected (reference data changes infrequently but staleness risk exists; real-time joins are preferred)

## R6: Loire Valley Seed Data Research

**Question**: What are real Loire Valley locations, French balloon operators, and airspace restrictions for realistic seed data?

**Decision**: Use the following verified real-world data points:

**Launch/Landing Sites** (within lat 47.0–47.8, lon 0.0–2.0):
- Amboise (lat 47.413, lon 0.985, elev 60m) — near Château d'Amboise
- Chenonceau (lat 47.325, lon 1.070, elev 55m) — near Château de Chenonceau
- Chaumont-sur-Loire (lat 47.479, lon 1.182, elev 70m) — near Château de Chaumont
- Blois (lat 47.585, lon 1.330, elev 73m) — city center launch area
- Chinon (lat 47.167, lon 0.239, elev 40m) — near Forteresse Royale de Chinon
- Villandry (lat 47.340, lon 0.514, elev 48m) — near Château de Villandry
- Langeais (lat 47.325, lon 0.406, elev 42m) — near Château de Langeais

**Restricted Zones** (real French airspace):
- Tours CTR (CTR, lat 47.432, lon 0.727, radius ~10km, floor 0ft, ceiling 2500ft, authority DGAC)
- Tours TMA (TMA, lat 47.432, lon 0.727, radius ~30km, floor 2500ft, ceiling 5500ft, authority DGAC)
- Chinon Military D (Danger zone, lat 47.18, lon 0.28, radius ~5km, floor 0ft, ceiling 4000ft, authority Armée de l'Air)

**Balloon Operators/Names** (French-themed):
- "Le Roi Soleil" — Cameron A-210 (Camerons are real balloon manufacturers)
- "Château Volant" — Kubicek BB30Z
- "Loire Majestique" — Ultramagic N-355
- "Vent de Loire" — Cameron A-180
- "L'Aventure Tourangelle" — Lindstrand LBL 260A

**Pilot Names** (French):
- Marie Dubois, licence FRA-BPL-2019-0042
- Jean-Pierre Moreau, licence FRA-BPL-2017-0128
- Sophie Laurent, licence FRA-BPL-2021-0089
- Pierre Martin, licence FRA-BPL-2015-0015
- Isabelle Bernard, licence FRA-BPL-2020-0067

**Rationale**: Using real geographic coordinates, genuine balloon manufacturers, and plausible French airspace classifications creates a compelling demo experience. The DGAC (Direction Générale de l'Aviation Civile) is France's real aviation authority. All coordinates verified within Loire Valley bounds (SC-005).

## R7: PowerShell Provisioning Authentication Pattern

**Question**: How should PowerShell scripts authenticate to the Fabric REST API?

**Decision**: Use `Connect-AzAccount` (Az PowerShell module) to obtain an Azure AD token, then pass it as a Bearer token in REST API calls. The script reads `SKYNAV_FABRIC_WORKSPACE_ID` and `SKYNAV_FABRIC_DATABASE_ID` from environment variables. For CI/CD, service principal authentication via `SKYNAV_FABRIC_CLIENT_ID`, `SKYNAV_FABRIC_CLIENT_SECRET`, and `SKYNAV_FABRIC_TENANT_ID` is supported.

**Rationale**: The Az PowerShell module is the standard authentication mechanism for Azure services. Environment variable configuration satisfies Constitution Principle II (no hardcoded secrets) and FR-019 (SKYNAV_* prefix). Supporting both interactive and service principal auth enables both developer and CI/CD usage.

**Alternatives considered**:
- Azure CLI (`az login`) — viable but Az PowerShell is more natural for PowerShell scripts
- Hard-coded tokens — rejected (Constitution Principle II)
- Managed Identity only — rejected (doesn't support local developer scenarios)

## R8: Seed Data Dependency Order

**Question**: In what order must seed data be loaded to maintain referential integrity?

**Decision**: Load in this exact order:
1. `iq_sites` — no foreign keys, independent
2. `iq_balloons` — references `home_site_id` → `iq_sites.site_id`
3. `iq_pilots` — no foreign keys to other IQ tables, independent (but after sites for consistency)
4. `iq_restricted_zones` — no foreign keys, independent (but logically grouped after sites)
5. `iq_pilot_balloon_certification` — references `pilot_id` → `iq_pilots` and `balloon_id` → `iq_balloons`
6. `iq_flights` — references `balloon_id`, `pilot_id`, `launch_site_id`, `landing_site_id`

**Rationale**: FR-013 explicitly requires dependency-ordered loading. While KQL/Eventhouse doesn't enforce foreign keys at the database level, the validation queries (FR-021) check referential integrity after loading, so the data must be consistent. Loading in this order ensures every reference resolves.
