# Mistral — History

## Project Context

- **Project:** SkyNav — Hot air balloon fleet management platform
- **User:** Fred (fredgis)
- **Tech Stack:** KQL (Kusto Query Language), Microsoft Fabric Eventhouse, PowerShell, YAML
- **Feature:** 004-iq-ontology — IQ Ontology & Reference Data Infrastructure
- **Branch:** `004-iq-ontology`

## Key Architecture

- 6 IQ ontology tables: iq_balloons, iq_pilots, iq_pilot_balloon_certification, iq_sites, iq_restricted_zones, iq_flights
- All tables use `.create-merge` for idempotent creation
- Seed data represents French Loire Valley balloon operations (lat 47.0–47.8, lon 0.0–2.0)
- 5 enrichment queries bridge streaming `balloon_telemetry` to reference data
- Spatial queries use `geo_distance_2points()` for zone/site proximity

## Key Files

- Spec: `specs/004-iq-ontology/spec.md`
- Data model: `specs/004-iq-ontology/data-model.md`
- Contracts: `specs/004-iq-ontology/contracts/iq-table-schemas.md`
- Tasks: `specs/004-iq-ontology/tasks.md`
- Table scripts: `src/eventhouse/tables/*.kql`
- Seed scripts: `src/eventhouse/seed/*.kql`
- Enrichment queries: `src/eventhouse/enrichment/*.kql`
- Validation queries: `src/eventhouse/validation/*.kql`

## Learnings

*(Append here as work progresses)*
