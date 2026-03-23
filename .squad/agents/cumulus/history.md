# Cumulus — History

## Learnings

- Project: SkyNav — hot air balloon fleet management with real-time telemetry
- Stack: TypeScript MCP server with @modelcontextprotocol/sdk, Zod, Vitest/MSW
- External APIs: OpenMeteo (weather/wind/AQ), FAA NOTAM, Nominatim, Overpass, Open-Elevation, sunrise-sunset.org
- MSW handlers in `src/mcp-server/test/handlers/` — one file per external API
- HTTP client: `fetchJson<T>()` with User-Agent header, timeout, error detection
- Error helpers: `makeErrorResponse()` with typed codes (VALIDATION_ERROR, UPSTREAM_ERROR, etc.)
- API details documented in `specs/005-mcp-server/research.md`
- User: flthibau
