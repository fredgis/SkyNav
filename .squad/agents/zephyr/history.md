# Zephyr — History

## Project Context

- **Project:** SkyNav — Hot air balloon fleet management platform
- **User:** Fred (fredgis)
- **Tech Stack:** YAML, Microsoft Fabric IQ Ontology, KQL reference tables
- **Feature:** 004-iq-ontology — IQ Ontology & Reference Data Infrastructure
- **Branch:** `004-iq-ontology`

## Key Architecture

- 6 Fabric IQ ontology entities: Balloon, Pilot, PilotBalloonCertification, Site, RestrictedZone, Flight
- Each entity maps to one KQL table with matching properties
- PilotBalloonCertification is a junction entity for Pilot↔Balloon many-to-many
- Flight entity has 4 relationships (Balloon, Pilot, launch Site, landing Site)
- Synonyms enable CopilotKit natural language queries ("which aircraft", "show me pilots near Tours")

## Key Files

- Spec: `specs/004-iq-ontology/spec.md`
- Data model: `specs/004-iq-ontology/data-model.md`
- Tasks: `specs/004-iq-ontology/tasks.md`
- Ontology entities: `src/ontology/entities/*.yaml`

## Learnings

*(Append here as work progresses)*
