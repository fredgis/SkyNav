# Zephyr — History

## Learnings

- Project: SkyNav — hot air balloon fleet management with real-time telemetry and geospatial intelligence
- Stack: TypeScript MCP server with @modelcontextprotocol/sdk, Zod validation, Vitest/MSW testing
- 8 geospatial tools: get-weather, get-wind-profile, get-notams, geocode, get-elevation, get-sun-times, get-air-quality, search-pois
- All specs live in `specs/005-mcp-server/` — spec.md is the source of truth for acceptance criteria
- 49 TDD tasks in 5 phases defined in `specs/005-mcp-server/tasks.md`
- Constitution Principle V: strict TypeScript, no `any`, Zod for external data
- Constitution Principle I: Spec-Driven TDD (red-green-refactor)
- User: flthibau
