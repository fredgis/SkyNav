# Research: MCP Geospatial Tools Server

**Feature**: 005-mcp-server  
**Date**: 2026-03-05  
**Purpose**: Resolve all technical unknowns before implementation

## R1: MCP Server Bootstrap with @modelcontextprotocol/sdk

**Question**: How to create and start an MCP server that registers tools with Zod schemas?

**Decision**: Use `McpServer` from `@modelcontextprotocol/sdk/server/mcp.js`. Register each tool via `server.tool(name, zodSchema, handler)` where the Zod schema object is passed directly (not wrapped in `z.object()` at registration — the SDK handles that). Start with `StdioServerTransport` for local development. Each handler returns `{ content: [{ type: "text", text: JSON.stringify(data) }] }`.

**Rationale**: The `McpServer` class provides built-in tool registration, Zod validation, and MCP protocol compliance. Passing the schema object directly at `server.tool()` level means the SDK validates inputs before the handler is called — invalid inputs never reach our code. Stdio transport is the simplest to start with and works with CopilotKit's MCP integration.

**Alternatives considered**:
- Low-level `Server` class from the SDK — rejected (more boilerplate; `McpServer` is the recommended high-level API)
- Building protocol handling manually — rejected (re-invents what the SDK provides)
- SSE transport initially — rejected (stdio is simpler for development; SSE can be added later)

## R2: Zod Schema Design for Tool Inputs

**Question**: How should Zod schemas be structured for MCP tool inputs with `.describe()` annotations?

**Decision**: Define each tool's input schema as a plain object of Zod fields (not wrapped in `z.object()`). Every field must have `.describe()` with a clear, concise description that helps LLMs understand the parameter. Use `.min()`, `.max()`, and `.default()` for numeric constraints. Use `z.enum()` for fixed-choice parameters (e.g., geocode mode). Export schemas for use in both tool registration and test validation.

**Rationale**: The `server.tool()` method accepts a record of Zod schemas, not a `z.object()`. `.describe()` annotations are critical because LLMs use them to decide which tool to call and how to fill parameters. Exporting schemas enables tests to validate input/output contracts independently.

**Alternatives considered**:
- JSON Schema definitions — rejected (Zod is the constitutional mandate; provides runtime validation + TypeScript inference)
- Minimal descriptions — rejected (LLMs need detailed descriptions for accurate tool selection)
- Shared schema file for all tools — rejected (co-location principle; each tool owns its schema)

## R3: HTTP Client Abstraction

**Question**: How to handle HTTP calls to 8 different external APIs with consistent error handling?

**Decision**: Create a shared `fetchJson<T>(url: string, options?: FetchOptions)` function in `http-client.ts`. It wraps `fetch()` with: (1) JSON content-type validation, (2) HTTP error detection (4xx/5xx), (3) network error wrapping, (4) configurable timeout via `AbortSignal.timeout()`, (5) default `User-Agent: SkyNav/1.0 (skynav-mcp)` header. Returns `T` on success or throws a typed `ApiError` that tools catch and convert to MCP error responses.

**Rationale**: 8 tools × 2+ HTTP calls each = significant duplication without a shared client. `AbortSignal.timeout()` is the modern Node.js approach (no external deps). Throwing typed errors (rather than returning Result types) keeps tool handlers clean — a single try/catch at the tool level converts to MCP error format. The User-Agent header satisfies Nominatim's usage policy (FR-006) and is good practice for all APIs.

**Alternatives considered**:
- `axios` — rejected (unnecessary dependency; native `fetch` is sufficient in Node.js 20+)
- `got` — rejected (same reasoning; native `fetch` available)
- Per-tool HTTP logic — rejected (massive duplication; inconsistent error handling)
- Result type (`{ ok: true, data } | { ok: false, error }`) — rejected (more verbose in tool handlers; try/catch is idiomatic TypeScript)

## R4: OpenMeteo Weather API Integration

**Question**: What is the correct OpenMeteo API query structure for current weather + hourly forecast?

**Decision**: Query `https://api.open-meteo.com/v1/forecast` with parameters: `latitude`, `longitude`, `current=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation`, `hourly=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation_probability`, `forecast_hours=24`, `timezone=auto`. Parse the response to extract `current` and `hourly` blocks, mapping to typed interfaces.

**Rationale**: OpenMeteo is free, requires no API key, and provides comprehensive weather data. The `current` block gives real-time conditions. Limiting `forecast_hours=24` keeps the response size manageable. `timezone=auto` returns times in the location's local timezone.

**Alternatives considered**:
- OpenWeatherMap — rejected (requires API key; OpenMeteo is free per spec assumptions)
- Weather.gov — rejected (US-only; SkyNav operates in France)

## R5: NOAA GFS Wind Profile Data

**Question**: How to retrieve wind data at multiple pressure levels from the NOAA GFS model?

**Decision**: Query the OpenMeteo pressure-level endpoint: `https://api.open-meteo.com/v1/forecast` with `pressure_level` parameters: `wind_speed_925hPa,wind_speed_850hPa,wind_speed_700hPa,wind_speed_500hPa,wind_direction_925hPa,wind_direction_850hPa,wind_direction_700hPa,wind_direction_500hPa` in the `hourly` parameter. OpenMeteo proxies GFS data, avoiding direct NOAA API complexity. Map pressure levels to approximate altitudes (925→750m, 850→1500m, 700→3000m, 500→5500m).

**Rationale**: OpenMeteo provides GFS-sourced pressure-level data through the same API as weather, eliminating the need for a separate NOAA GFS integration. The 4 pressure levels (925, 850, 700, 500 hPa) match the spec requirement and cover the altitude range relevant for balloon operations. This removes the need for `SKYNAV_NOAA_API_KEY`.

**Alternatives considered**:
- Direct NOAA GFS GRIB access — rejected (requires GRIB parsing, authentication, large data downloads)
- NOAA NOMADS OPeNDAP — rejected (complex API, inconsistent availability)
- Only surface wind — rejected (spec requires altitude-specific wind data at 4 levels)

## R6: FAA NOTAM API Integration

**Question**: How to query FAA NOTAMs by geographic bounding box?

**Decision**: Query the FAA NOTAM API at `https://external-api.faa.gov/notamapi/v1/notams` with parameters: `locationLatitude`, `locationLongitude`, `locationRadius` (derived from bounding box), `startDate`, `endDate`. Requires `SKYNAV_FAA_API_KEY` in the `client_id` header. Parse the response to extract NOTAM text, affected altitudes, and effective dates. If the API key is missing, return a typed error with `MISSING_CREDENTIAL` code.

**Rationale**: The FAA NOTAM API is the authoritative source for aviation notices. While the spec mentions bounding box input, the FAA API uses point + radius, so the tool converts the bounding box center and diagonal to approximate the search area. Missing credentials are handled gracefully per FR-013/FR-014.

**Alternatives considered**:
- Scraping NOTAM websites — rejected (fragile, ToS violation)
- ICAO NOTAM API — rejected (also requires credentials; FAA is the spec-specified source)
- Hardcoded test NOTAMs — rejected (only for test fixtures; production must use real API)

## R7: Nominatim Geocoding with User-Agent Compliance

**Question**: How to implement forward/reverse geocoding while complying with Nominatim usage policy?

**Decision**: Forward: `GET https://nominatim.openstreetmap.org/search?q={query}&format=jsonv2&limit=1`. Reverse: `GET https://nominatim.openstreetmap.org/reverse?lat={lat}&lon={lon}&format=jsonv2`. Both require `User-Agent: SkyNav/1.0 (skynav-mcp; contact@skynav.dev)` header. The tool accepts a `mode` parameter (`"forward"` | `"reverse"`) and either a `query` string or `latitude`/`longitude` coordinates.

**Rationale**: Nominatim's usage policy requires a descriptive User-Agent and prohibits bulk usage. Our single-query-per-invocation pattern complies. The `jsonv2` format provides structured results with `display_name`, `lat`, `lon`. Adding `limit=1` prevents over-fetching for forward geocoding.

**Alternatives considered**:
- Google Geocoding API — rejected (requires API key and billing; Nominatim is free)
- MapBox geocoding — rejected (requires API key; unnecessary for this use case)

## R8: OSM Overpass API for POI Search

**Question**: How to construct Overpass QL queries for nearby POI search with amenity/leisure filters?

**Decision**: Use the Overpass API at `https://overpass-api.de/api/interpreter` with POST body containing an Overpass QL query. Query template:

```
[out:json][timeout:10];
(
  node["amenity"="{tag}"](around:{radius},{lat},{lon});
  node["leisure"="{tag}"](around:{radius},{lat},{lon});
);
out body;
```

Parse the response `elements` array to extract `tags.name`, `tags.amenity` or `tags.leisure`, `lat`, `lon`. Compute distance from search origin using the Haversine formula.

**Rationale**: Overpass QL `around` filter is more natural than bounding box for radius-based POI search. Querying both `amenity` and `leisure` tags covers the spec's requirement for parks, helipads, and other landing site types. The 10s timeout prevents hanging on large queries.

**Alternatives considered**:
- Nominatim search with type filter — rejected (Nominatim is for geocoding, not POI discovery)
- Google Places API — rejected (requires API key; OSM data is comprehensive and free)
- Pre-downloaded OSM data — rejected (requires storage; live queries are appropriate for this use case)

## R9: MSW Testing Strategy

**Question**: What is the optimal MSW setup for testing 8 tools with shared and per-test handler overrides?

**Decision**: Global MSW server setup in `test/setup.ts` with success handlers registered in `beforeAll`. Individual handler files in `test/handlers/` export arrays of `HttpHandler` objects. Tests import and compose handlers as needed. Per-test error scenarios use `mockServer.use()` to temporarily override success handlers. Vitest config references `test/setup.ts` as `setupFiles`.

**Rationale**: Separating handlers by API source keeps them organized and allows tools to share handlers when they use the same API (e.g., `get-weather` and `get-air-quality` both hit OpenMeteo). The `mockServer.use()` override pattern is the standard MSW approach for per-test error simulation without affecting other tests (handlers reset in `afterEach`).

**Alternatives considered**:
- Inline handlers in each test file — rejected (massive duplication; 8 tools × success + error handlers)
- Global error handlers — rejected (can't test tool-specific error behavior)
- Nock instead of MSW — rejected (MSW is the constitutional mandate; better developer experience)

## R10: Error Response Format

**Question**: What is the consistent error format across all tools?

**Decision**: All tool errors return MCP-formatted responses (never throw). Error shape:

```typescript
interface ToolError {
  error: {
    code: "VALIDATION_ERROR" | "UPSTREAM_ERROR" | "NETWORK_ERROR" | "INVALID_RESPONSE" | "MISSING_CREDENTIAL";
    message: string;
    status?: number;  // HTTP status code when applicable
  };
}
```

A helper function `makeErrorResponse(code, message, status?)` wraps this in the MCP format: `{ content: [{ type: "text", text: JSON.stringify(errorObj) }] }`.

**Rationale**: Consistent error codes let the CopilotKit agent (or any MCP client) programmatically detect and respond to failures. Returning errors as valid MCP responses (instead of throwing) ensures the MCP protocol connection stays healthy. The 5 error codes cover all failure modes identified in the spec edge cases.

**Alternatives considered**:
- Throwing exceptions — rejected (breaks MCP protocol; spec FR-013 prohibits unstructured exceptions)
- String error messages only — rejected (no machine-readable classification; harder for agents to handle)
- HTTP-style status codes only — rejected (validation errors and missing credentials aren't HTTP errors)
