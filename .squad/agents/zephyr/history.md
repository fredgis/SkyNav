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
## Learnings

- Project: SkyNav — hot air balloon fleet management with real-time telemetry and geospatial intelligence
- Stack: TypeScript MCP server with @modelcontextprotocol/sdk, Zod validation, Vitest/MSW testing
- 8 geospatial tools: get-weather, get-wind-profile, get-notams, geocode, get-elevation, get-sun-times, get-air-quality, search-pois
- All specs live in `specs/005-mcp-server/` — spec.md is the source of truth for acceptance criteria
- 49 TDD tasks in 5 phases defined in `specs/005-mcp-server/tasks.md`
- Constitution Principle V: strict TypeScript, no `any`, Zod for external data
- Constitution Principle I: Spec-Driven TDD (red-green-refactor)
- User: flthibau
