# Feature Specification: IQ Ontology & Reference Data Infrastructure

**Feature Branch**: `004-iq-ontology`  
**Created**: 2026-03-17  
**Status**: Draft  
**Input**: User description: "Build the IQ (Intelligence Query) ontology reference data layer for the SkyNav hot air balloon fleet management platform, including KQL table definitions, seed data, Fabric IQ ontology YAML, enrichment query integration, and PowerShell provisioning scripts."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Reference Data Tables for Fleet Registry (Priority: P1)

A platform engineer provisions the IQ ontology tables in Microsoft Fabric Eventhouse so that the SkyNav system has a structured registry of balloons, pilots, sites, flights, restricted zones, and pilot-balloon certifications. These tables serve as the single source of truth for all reference data consumed by dashboards, enrichment queries, and the conversational AI agent.

**Why this priority**: Without the reference data tables, no downstream feature (enrichment queries, CopilotKit agent, Fabric IQ) can resolve balloon names, pilot details, or site locations. This is the foundational data layer everything depends on.

**Independent Test**: Run the table creation scripts against an empty Eventhouse database. Verify all 6 tables exist with correct column names, types, and no data loss on re-run (idempotent).

**Acceptance Scenarios**:

1. **Given** an empty Eventhouse database, **When** the table creation scripts are executed, **Then** 6 tables are created: iq_balloons, iq_pilots, iq_pilot_balloon_certification, iq_sites, iq_restricted_zones, iq_flights.
2. **Given** the tables already exist with data, **When** the creation scripts are re-executed, **Then** existing data is preserved and no errors occur (idempotent `.create-merge`).
3. **Given** the iq_balloons table, **When** its schema is inspected, **Then** it contains columns: balloon_id (string), balloon_name (string), model (string), manufacturer (string), envelope_volume_m3 (real), max_altitude_m (real), registration (string), status (string), home_site_id (string).
4. **Given** the iq_flights table, **When** its schema is inspected, **Then** it contains foreign key columns (balloon_id, pilot_id, launch_site_id, landing_site_id) that reference the corresponding registry tables.

---

### User Story 2 — Realistic French Seed Data (Priority: P1)

A data analyst queries the IQ tables and finds realistic reference data representing a French hot air balloon operation in the Loire Valley region. The seed data includes real French balloon operators, named pilots, actual launch sites near châteaux, and genuine restricted airspace zones (e.g., Tours CTR). This enables meaningful demos and realistic query results.

**Why this priority**: Empty tables have no value for demos, testing, or development. Seed data makes the platform immediately usable and demonstrable. Co-prioritized with P1 because tables without data are inert.

**Independent Test**: Run the seed data scripts after table creation. Query each table and verify rows exist with plausible French names, Loire Valley coordinates, and valid restricted zones.

**Acceptance Scenarios**:

1. **Given** the 6 IQ tables exist and are empty, **When** the seed data scripts are executed, **Then** each table contains at least 3 rows of realistic data.
2. **Given** the seed data is loaded, **When** querying iq_sites, **Then** all sites have coordinates within the Loire Valley region (latitude ~47.0–47.8, longitude ~0.0–2.0) and include recognizable locations.
3. **Given** the seed data is loaded, **When** querying iq_restricted_zones, **Then** at least one zone represents a real French airspace restriction (e.g., Tours CTR) with plausible center coordinates and dimensions.
4. **Given** the seed data is loaded, **When** querying iq_pilot_balloon_certification, **Then** each certification row references valid pilot_id and balloon_id values that exist in the respective registry tables.
5. **Given** the seed data scripts are re-executed, **Then** no duplicate rows are created (idempotent loading).

---

### User Story 3 — Fabric IQ Ontology for Natural Language Queries (Priority: P2)

A CopilotKit agent user asks natural language questions like "Which balloons are certified for pilot Marie Dubois?" or "Show me all launch sites near Tours." The Fabric IQ ontology YAML definitions map these questions to the correct entities, relationships, and measures, enabling the conversational agent to resolve queries accurately.

**Why this priority**: The ontology layer enables natural language access to reference data via CopilotKit and Fabric IQ. It depends on the tables and seed data (P1) being in place first, but is essential for the conversational experience.

**Independent Test**: Validate that each YAML entity definition loads without errors, contains required fields (properties, relationships, synonyms), and that entity relationships form a connected graph covering all 6 tables.

**Acceptance Scenarios**:

1. **Given** the ontology YAML files, **When** parsed, **Then** 6 entity definitions exist: Balloon, Pilot, PilotBalloonCertification, Site, RestrictedZone, Flight.
2. **Given** the Balloon entity definition, **When** inspected, **Then** it includes synonyms (e.g., "aircraft", "ship"), a primary key (balloon_id), and a many-to-many relationship to Pilot via PilotBalloonCertification.
3. **Given** the Flight entity definition, **When** inspected, **Then** it references Balloon, Pilot, and Site entities through relationships.
4. **Given** all ontology YAML files, **When** relationships are mapped, **Then** every foreign key column in the KQL tables has a corresponding relationship defined in the ontology.

---

### User Story 4 — Enrichment Query Verification (Priority: P2)

A developer runs the enrichment queries from spec 003 (enrich-balloon, enrich-pilot, enrich-zones, enrich-sites, enrich-flight) against the ontology tables and confirms they return correct results. Any missing enrichment queries are identified and added to ensure full coverage.

**Why this priority**: Enrichment queries are the bridge between streaming telemetry and reference data. They must work correctly against the ontology tables for the MCP server and dashboard to display enriched data. Depends on P1 tables and seed data.

**Independent Test**: Execute each enrichment query against the seeded database. Verify each query returns rows with joined reference data (e.g., enrich-balloon returns balloon metadata alongside telemetry).

**Acceptance Scenarios**:

1. **Given** the IQ tables are seeded and balloon_telemetry contains data, **When** the enrich-balloon query is executed, **Then** it returns balloon_name, model, manufacturer, and status joined to telemetry by balloon_id.
2. **Given** the IQ tables are seeded, **When** the enrich-pilot query is executed, **Then** it returns pilot first_name, last_name, license_number, and rating for active flights.
3. **Given** the IQ tables are seeded, **When** the enrich-zones query is executed, **Then** it identifies which restricted zones a balloon's coordinates fall within, based on center and radius.
4. **Given** the IQ tables are seeded, **When** the enrich-sites query is executed, **Then** it returns the nearest launch/landing sites to a given coordinate with distance.
5. **Given** all 5 enrichment queries, **When** reviewed for coverage, **Then** every foreign key relationship in the IQ tables is exercised by at least one enrichment query.

---

### User Story 5 — Automated Provisioning and Validation (Priority: P3)

A DevOps engineer runs a single provisioning script to create all IQ tables, load seed data, and validate referential integrity in one idempotent operation. The script uses environment variables for Fabric workspace and database configuration and reports success/failure for each step.

**Why this priority**: Automation ensures repeatable, error-free provisioning across environments. It builds on all prior stories (tables, seed data, integrity) and packages them into a single executable workflow. Ranked P3 because manual execution of individual scripts (P1) works first.

**Independent Test**: Run the provisioning script against a fresh Fabric workspace with only the required environment variables set. Verify all tables are created, seeded, and pass validation checks.

**Acceptance Scenarios**:

1. **Given** a Fabric Eventhouse database and valid `SKYNAV_*` environment variables, **When** the provisioning script is executed, **Then** all 6 IQ tables are created.
2. **Given** the provisioning script has created tables, **When** it proceeds to seeding, **Then** all tables are populated with seed data.
3. **Given** the provisioning script has seeded data, **When** it runs validation, **Then** it checks referential integrity: every balloon_id in iq_flights exists in iq_balloons, every pilot_id in iq_flights exists in iq_pilots, every site_id in iq_flights exists in iq_sites, every certification references valid balloon/pilot pairs.
4. **Given** the provisioning script encounters a missing environment variable, **When** it starts, **Then** it fails immediately with a clear error message listing the missing variable.
5. **Given** the provisioning script is run a second time, **When** it completes, **Then** table counts and data remain unchanged (fully idempotent).

---

### Edge Cases

- What happens when a `.create-merge` table script is run against a table with additional columns added manually? The merge preserves existing columns and adds any new ones defined in the script.
- What happens when seed data references a balloon_id or pilot_id that doesn't exist yet? Seed scripts must load tables in dependency order: sites first, then balloons, then pilots, then certifications, then flights.
- What happens when the Fabric REST API is unreachable during provisioning? The script logs the connection error and exits with a non-zero code without partial state corruption.
- What happens when a restricted zone has active_from in the future? The zone should still be stored but enrichment queries should filter by current date when checking active zones.
- What happens when two pilots share the same license number? The iq_pilots table should treat license_number as unique; seed data must not contain duplicates.
- What happens when a flight has no landing_site_id (still airborne)? The landing_site_id column must be nullable, and queries must handle null gracefully.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST define 6 KQL tables using `.create-merge` statements: iq_balloons, iq_pilots, iq_pilot_balloon_certification, iq_sites, iq_restricted_zones, iq_flights.
- **FR-002**: All table creation scripts MUST be idempotent — re-execution preserves existing data and does not produce errors.
- **FR-003**: Column names MUST avoid KQL reserved words (e.g., use `balloon_name` not `name`, use `site_name` not `name`).
- **FR-004**: All date/time columns MUST use ISO 8601 format (datetime type in KQL).
- **FR-005**: The iq_balloons table MUST include columns: balloon_id (string, primary), balloon_name (string), model (string), manufacturer (string), envelope_volume_m3 (real), max_altitude_m (real), registration (string), status (string: active/maintenance/retired), home_site_id (string).
- **FR-006**: The iq_pilots table MUST include columns: pilot_id (string, primary), first_name (string), last_name (string), license_number (string, unique), license_expiry (datetime), rating (string: student/private/commercial), phone (string), email (string), status (string).
- **FR-007**: The iq_pilot_balloon_certification table MUST include columns: pilot_id (string), balloon_id (string), certified_date (datetime), expiry_date (datetime), certification_type (string).
- **FR-008**: The iq_sites table MUST include columns: site_id (string, primary), site_name (string), latitude (real), longitude (real), elevation_m (real), site_type (string: launch/landing/both), runway_heading_deg (real), max_wind_knots (real), status (string).
- **FR-009**: The iq_restricted_zones table MUST include columns: zone_id (string, primary), zone_name (string), zone_type (string: CTR/TMA/P/R/D), center_latitude (real), center_longitude (real), radius_km (real), floor_ft (int), ceiling_ft (int), authority (string), active_from (datetime), active_to (datetime).
- **FR-010**: The iq_flights table MUST include columns: flight_id (string, primary), balloon_id (string), pilot_id (string), launch_site_id (string), landing_site_id (string, nullable), planned_departure (datetime), actual_departure (datetime), actual_arrival (datetime, nullable), passengers (int), flight_status (string), notes (string).
- **FR-011**: Seed data MUST represent a realistic French hot air balloon operation in the Loire Valley region with French operator names, pilot names, and recognizable site locations.
- **FR-012**: Seed data for iq_restricted_zones MUST include at least one real French airspace restriction (e.g., Tours CTR) with accurate center coordinates and dimensions.
- **FR-013**: Seed data loading MUST follow dependency order to ensure referential integrity: sites → balloons → pilots → certifications → flights.
- **FR-014**: Seed data loading MUST be idempotent — re-execution does not create duplicate rows.
- **FR-015**: System MUST provide 6 Fabric IQ ontology YAML entity definitions (Balloon, Pilot, PilotBalloonCertification, Site, RestrictedZone, Flight) with properties, relationships, and synonyms.
- **FR-016**: Ontology relationships MUST map all foreign key references: Balloon↔Pilot (via Certification), Flight→Balloon, Flight→Pilot, Flight→LaunchSite, Flight→LandingSite, Balloon→HomeSite.
- **FR-017**: Ontology entities MUST include synonym arrays for natural language query resolution.
- **FR-018**: The 5 enrichment queries from spec 003 (enrich-balloon, enrich-pilot, enrich-zones, enrich-sites, enrich-flight) MUST return correct results when executed against the IQ ontology tables.
- **FR-019**: Provisioning scripts MUST read Fabric workspace and database identifiers from environment variables with the `SKYNAV_` prefix.
- **FR-020**: Provisioning scripts MUST validate that all required environment variables are set before executing any operations.
- **FR-021**: Validation queries MUST check referential integrity across all foreign key relationships in the IQ tables.
- **FR-022**: The iq_balloons table MUST use balloon_id as its identifier, aligning with the existing balloon_telemetry table's foreign key.

### Key Entities

- **Balloon**: A registered hot air balloon in the SkyNav fleet. Attributes: unique ID, display name, model, manufacturer, envelope volume, max altitude, registration number, operational status, home site. Relationships: certified by many Pilots (via Certification), referenced by Flights, based at a Site.
- **Pilot**: A licensed balloon pilot. Attributes: unique ID, name, license number, license expiry, rating level, contact information, status. Relationships: certified for many Balloons (via Certification), assigned to Flights.
- **PilotBalloonCertification**: A many-to-many association recording which pilots are certified to fly which balloons. Attributes: pilot reference, balloon reference, certification date, expiry date, certification type. Governs flight assignment eligibility.
- **Site**: A geographic location used for balloon launches and/or landings. Attributes: unique ID, name, coordinates, elevation, site type, runway heading, maximum wind limit, status. Relationships: origin/destination for Flights, home base for Balloons, proximity to Restricted Zones.
- **RestrictedZone**: An airspace restriction that balloons must avoid. Attributes: unique ID, name, zone classification (CTR/TMA/P/R/D), center coordinates, radius, altitude floor/ceiling, governing authority, active period. Used by enrichment queries to check flight path proximity.
- **Flight**: A record of a balloon flight from launch to landing. Attributes: unique ID, assigned balloon, pilot, launch site, landing site, departure/arrival times, passenger count, flight status, notes. Central entity linking Balloon, Pilot, and Site.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All 6 IQ tables can be created in an empty Eventhouse database in a single script execution with zero errors.
- **SC-002**: Table creation scripts can be re-executed 3 times consecutively without errors or data loss (idempotency verified).
- **SC-003**: Each of the 6 IQ tables contains at least 3 rows of seed data after loading, with a minimum of 5 balloons and 5 pilots total.
- **SC-004**: 100% of foreign key references in seed data resolve to valid records in the referenced table (referential integrity holds).
- **SC-005**: All seed data coordinates for sites fall within the Loire Valley region (latitude 47.0–47.8, longitude 0.0–2.0).
- **SC-006**: All 6 Fabric IQ ontology YAML files parse without errors and contain required sections (properties, relationships, synonyms).
- **SC-007**: All 5 enrichment queries return non-empty result sets when executed against seeded IQ tables with matching telemetry data.
- **SC-008**: Provisioning script completes end-to-end (create tables, load seed data, validate integrity) in under 2 minutes.
- **SC-009**: Validation script detects and reports at least one referential integrity violation when deliberately introduced (e.g., orphaned balloon_id in iq_flights).
- **SC-010**: A new team member can provision the complete IQ ontology from scratch using only the provisioning script and documented environment variables within 5 minutes.
