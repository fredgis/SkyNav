# Feature Specification: MCP Geospatial Tools Server

**Feature Branch**: `005-mcp-server`  
**Created**: 2026-03-05  
**Status**: Draft  
**Input**: User description: "Build a TypeScript MCP server that registers 8 geospatial tools via the Model Context Protocol for the CopilotKit agent to consume — weather, wind profiles, NOTAMs, geocoding, elevation, sun times, air quality, and POI search."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Weather and Wind Data for Flight Planning (Priority: P1)

A fleet coordinator asks the CopilotKit agent "What are the current conditions at Amboise?" The agent invokes the `get-weather` tool with Amboise's coordinates and receives current temperature, wind speed, precipitation, and an hourly forecast. For altitude-specific planning, the coordinator asks "What's the wind at 3000 feet?" and the agent invokes `get-wind-profile` to retrieve wind speed and direction at multiple pressure levels (925, 850, 700, 500 hPa). The coordinator uses this data to decide whether to launch, which altitude to target, and which direction the balloon will drift.

**Why this priority**: Weather and wind data are the most critical inputs for hot air balloon flight safety. Without real-time conditions and altitude-specific wind profiles, no launch decision can be made. These two tools form the foundation of every flight planning conversation.

**Independent Test**: Start the MCP server, invoke `get-weather` with coordinates (47.413, 0.985) and verify a structured response with current conditions and hourly forecast. Invoke `get-wind-profile` with the same coordinates and verify wind data at 4 pressure levels.

**Acceptance Scenarios**:

1. **Given** the MCP server is running, **When** the `get-weather` tool is invoked with valid latitude and longitude, **Then** it returns current conditions (temperature, wind speed, wind direction, precipitation) and an hourly forecast for the next 24 hours.
2. **Given** valid coordinates in the Loire Valley, **When** `get-wind-profile` is invoked, **Then** it returns wind speed and direction at 4 altitude levels (925, 850, 700, 500 hPa).
3. **Given** invalid coordinates (latitude > 90 or longitude > 180), **When** either tool is invoked, **Then** it rejects the input with a Zod validation error before making any HTTP request.
4. **Given** the upstream weather API is unreachable, **When** `get-weather` is invoked, **Then** it returns a typed error response with an error code and message instead of crashing.

---

### User Story 2 — Airspace Safety: NOTAMs and Elevation (Priority: P1)

A pilot preparing for a morning flight asks "Are there any flight restrictions near Chenonceau today?" The agent invokes `get-notams` with a bounding box around Chenonceau and the current date range, returning active aviation notices filtered by altitude. The pilot also asks "What's the terrain height at the planned landing site?" and the agent invokes `get-elevation` to determine ground clearance, ensuring the balloon maintains safe altitude above terrain obstacles.

**Why this priority**: Airspace restrictions and terrain awareness are safety-critical. Flying through a restricted zone or into terrain is the highest-consequence failure mode. These tools must be available before any flight.

**Independent Test**: Invoke `get-notams` with a bounding box around the Loire Valley and today's date. Verify it returns a list of NOTAMs (or an empty list if none active). Invoke `get-elevation` with landing site coordinates and verify a numeric elevation in meters.

**Acceptance Scenarios**:

1. **Given** a geographic bounding box and date range, **When** `get-notams` is invoked, **Then** it returns a list of active NOTAMs with their descriptions, affected altitudes, and effective dates.
2. **Given** a bounding box with no active NOTAMs, **When** `get-notams` is invoked, **Then** it returns an empty list (not an error).
3. **Given** valid coordinates, **When** `get-elevation` is invoked, **Then** it returns the terrain elevation in meters at that point.
4. **Given** the FAA NOTAM API requires authentication, **When** `get-notams` is invoked without `SKYNAV_FAA_API_KEY` set, **Then** it returns a clear error message indicating the missing credential.

---

### User Story 3 — Location Intelligence: Geocoding and POI Search (Priority: P2)

A coordinator types "Find landing sites near Amboise" in the CopilotKit chat. The agent first invokes `geocode` to resolve "Amboise" into coordinates, then invokes `search-pois` with those coordinates to find nearby open fields, parks, and helipads suitable for landing. The results include distance from the search point and amenity type, helping the coordinator identify the best landing options. For reverse geocoding, a pilot reports coordinates from their GPS and `geocode` converts them to a human-readable address.

**Why this priority**: Location resolution and POI search enable the conversational agent to understand natural language place references and provide actionable landing site recommendations. These are high-value tools for the demo but not safety-critical.

**Independent Test**: Invoke `geocode` with "Amboise, France" and verify it returns coordinates near (47.413, 0.985). Invoke `search-pois` with those coordinates and an amenity filter and verify a list of nearby points of interest.

**Acceptance Scenarios**:

1. **Given** a place name, **When** `geocode` is invoked in forward mode, **Then** it returns latitude, longitude, and a display name for the location.
2. **Given** coordinates, **When** `geocode` is invoked in reverse mode, **Then** it returns a human-readable address string.
3. **Given** all requests to Nominatim, **When** the tool sends HTTP requests, **Then** each request includes a `User-Agent` header identifying the SkyNav application per Nominatim usage policy.
4. **Given** coordinates and an amenity/leisure filter (e.g., "park", "helipad"), **When** `search-pois` is invoked, **Then** it returns nearby POIs with name, type, distance, and coordinates.
5. **Given** a search radius, **When** `search-pois` is invoked, **Then** results are limited to POIs within that radius.

---

### User Story 4 — Flight Window Planning: Sun Times and Air Quality (Priority: P2)

A coordinator planning tomorrow's flights asks "When is sunrise at Chaumont-sur-Loire?" The agent invokes `get-sun-times` and returns dawn, sunrise, solar noon, sunset, and dusk times. The coordinator then asks "What's the air quality?" and the agent invokes `get-air-quality` to check PM2.5, PM10, and AQI values, assessing visibility conditions and passenger comfort before confirming the flight window.

**Why this priority**: Flight window timing (sunrise/sunset) and visibility conditions (air quality) are important for operational planning but are supplementary to core weather and safety data. They round out the tool set for a complete planning experience.

**Independent Test**: Invoke `get-sun-times` with Loire Valley coordinates and verify it returns dawn, sunrise, sunset, and dusk times as ISO timestamps. Invoke `get-air-quality` with the same coordinates and verify it returns PM2.5, PM10, and AQI values.

**Acceptance Scenarios**:

1. **Given** valid coordinates, **When** `get-sun-times` is invoked, **Then** it returns dawn, sunrise, solar noon, sunset, and dusk times for that location.
2. **Given** the returned sun times, **When** comparing them, **Then** dawn < sunrise < solar noon < sunset < dusk (chronological order).
3. **Given** valid coordinates, **When** `get-air-quality` is invoked, **Then** it returns PM2.5, PM10, and AQI index values.
4. **Given** the upstream sunrise-sunset API is unavailable, **When** `get-sun-times` is invoked, **Then** it returns a typed error response rather than throwing an unstructured exception.

---

### User Story 5 — Server Lifecycle and Tool Discovery (Priority: P1)

A developer starts the MCP server locally and connects it to a CopilotKit agent for development. The server starts successfully, registers all 8 tools with their Zod-validated input schemas and `.describe()` annotations, and responds to the MCP tool discovery protocol so the agent can enumerate available tools with their parameter descriptions. The developer can also run the full test suite to verify all tools work correctly with mocked HTTP responses.

**Why this priority**: The server must start, register tools, and be discoverable before any tool can be invoked. This is the infrastructure foundation for all other stories. Testing infrastructure is equally critical for development velocity.

**Independent Test**: Start the MCP server and verify it registers 8 tools. Send a tool discovery request and verify all 8 tools appear with their input schemas. Run `vitest` and verify all tests pass with mocked HTTP.

**Acceptance Scenarios**:

1. **Given** a developer runs the MCP server, **When** it initializes, **Then** exactly 8 tools are registered: `get-weather`, `get-wind-profile`, `get-notams`, `geocode`, `get-elevation`, `get-sun-times`, `get-air-quality`, `search-pois`.
2. **Given** the server is running, **When** a client sends a tool discovery request, **Then** each tool's schema includes input parameter names, types, constraints, and `.describe()` annotations.
3. **Given** all tools are registered, **When** each tool returns a response, **Then** it follows the consistent format: `{ content: [{ type: "text", text: JSON.stringify(data) }] }`.
4. **Given** the test suite, **When** a developer runs `vitest`, **Then** all tests pass using MSW-mocked HTTP responses with zero real network calls.
5. **Given** the server configuration, **When** inspecting environment variable usage, **Then** all external API credentials use the `SKYNAV_` prefix and no secrets are hardcoded.

---

### Edge Cases

- What happens when an upstream API returns a non-JSON response (e.g., HTML error page)? The tool must detect the content type mismatch and return a typed error rather than attempting to parse HTML as JSON.
- What happens when Nominatim rate-limits requests (HTTP 429)? The `geocode` tool must return a clear error indicating rate limiting, not retry indefinitely.
- What happens when `get-notams` is called with a bounding box that spans the entire globe? The tool should validate that the bounding box is within reasonable size limits before making the API call.
- What happens when `get-elevation` receives coordinates in the ocean? The API should still return an elevation (likely 0 or negative), and the tool should pass it through without error.
- What happens when `search-pois` finds no results for the given filter? The tool must return an empty list, not an error.
- What happens when the `SKYNAV_FAA_API_KEY` is set but expired or invalid? The tool should surface the upstream 401/403 error as a typed error response with actionable guidance.
- What happens when `get-wind-profile` receives valid coordinates but the NOAA GFS model has no data for that region? The tool should return a typed error indicating data unavailability.
- What happens when `get-air-quality` is called for a location where no monitoring station data exists? The tool should return whatever data the API provides (possibly interpolated) or indicate limited data availability.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Server MUST register exactly 8 tools via the Model Context Protocol using `server.tool()`.
- **FR-002**: The `get-weather` tool MUST accept latitude and longitude and return current weather conditions (temperature, wind speed, wind direction, precipitation) plus an hourly forecast from the OpenMeteo API.
- **FR-003**: The `get-wind-profile` tool MUST accept latitude and longitude and return wind speed and direction at 4 pressure levels (925, 850, 700, 500 hPa) from the NOAA GFS model.
- **FR-004**: The `get-notams` tool MUST accept a geographic bounding box (min/max latitude and longitude), a date range, and optional altitude bounds, and return active aviation notices from the FAA NOTAM API.
- **FR-005**: The `geocode` tool MUST support both forward geocoding (place name → coordinates) and reverse geocoding (coordinates → address) using the Nominatim API.
- **FR-006**: The `geocode` tool MUST include a `User-Agent` header identifying the SkyNav application on every request to Nominatim, per their usage policy.
- **FR-007**: The `get-elevation` tool MUST accept latitude and longitude and return terrain elevation in meters from the Open-Elevation API.
- **FR-008**: The `get-sun-times` tool MUST accept latitude and longitude and return dawn, sunrise, solar noon, sunset, and dusk times from the sunrise-sunset.org API.
- **FR-009**: The `get-air-quality` tool MUST accept latitude and longitude and return PM2.5, PM10, and AQI values from the OpenMeteo Air Quality API.
- **FR-010**: The `search-pois` tool MUST accept latitude, longitude, a search radius, and an amenity/leisure filter tag, and return nearby points of interest from the OSM Overpass API.
- **FR-011**: All tool input schemas MUST be defined using Zod with `.describe()` annotations on every field to support LLM tool selection and parameter extraction.
- **FR-012**: All tools MUST return responses in the consistent MCP format: `{ content: [{ type: "text", text: JSON.stringify(data) }] }`.
- **FR-013**: All tools MUST handle upstream HTTP errors by returning typed error responses with an error code and human-readable message, never by throwing unstructured exceptions.
- **FR-014**: All external API credentials MUST be read from environment variables using the `SKYNAV_` prefix, with no hardcoded secrets in source code.
- **FR-015**: Each tool MUST have a dedicated test file using Vitest with MSW handlers to mock all HTTP interactions, verifying both success and error paths.
- **FR-016**: The server MUST be written in TypeScript with strict mode enabled and no `any` types.

### Key Entities

- **MCP Server**: The TypeScript server instance that registers tools and handles MCP protocol communication. Identified by name "skynav-mcp" and a semantic version.
- **Tool**: A registered MCP function with a name, Zod input schema (with field descriptions), and an async handler that calls an external API and returns structured data. Each tool is independently invocable by a connected agent.
- **Tool Response**: The standardized return format from every tool: `{ content: [{ type: "text", text: JSON.stringify(data) }] }`. Error responses follow the same structure with error details serialized in the text field.
- **Weather Data**: Current conditions (temperature, wind speed, wind direction, precipitation) and hourly forecast arrays returned by `get-weather`.
- **Wind Profile**: Wind speed and direction measurements at multiple pressure levels (925, 850, 700, 500 hPa), representing atmospheric conditions at different altitudes.
- **NOTAM**: An aviation notice with a description, geographic scope, affected altitude range, and effective date range. Filtered by bounding box and date for relevance.
- **Geocoding Result**: A location resolved from a place name (forward) or coordinates (reverse), containing latitude, longitude, and a display name or address.
- **Point of Interest**: A geographic feature from OpenStreetMap with a name, type (amenity/leisure tag), coordinates, and distance from the search origin.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All 8 tools are discoverable by a connected MCP client and return valid responses for well-formed inputs.
- **SC-002**: 100% of tool inputs are validated by Zod schemas before any external API call is made — invalid inputs are rejected with descriptive validation errors.
- **SC-003**: Every tool response conforms to the MCP format `{ content: [{ type: "text", text: ... }] }` with no exceptions.
- **SC-004**: A developer can start the MCP server and invoke any tool within 60 seconds of cloning the repository (no external credentials required for weather, elevation, geocoding, sun times, or air quality tools).
- **SC-005**: The full test suite passes with zero real network calls — all external HTTP interactions are mocked via MSW.
- **SC-006**: Each tool handles upstream API failures gracefully — returning a typed error response instead of crashing, for 100% of simulated failure scenarios in tests.
- **SC-007**: The `geocode` tool includes the required `User-Agent` header on 100% of requests to Nominatim.
- **SC-008**: Wind profile data returns measurements at all 4 requested pressure levels (925, 850, 700, 500 hPa) for valid coordinates.
- **SC-009**: The NOTAM tool correctly filters results by the provided date range and altitude bounds — returning only relevant notices.
- **SC-010**: The POI search tool returns results within the specified radius and matching the requested amenity/leisure filter — no unfiltered results leak through.

## Assumptions

- OpenMeteo (weather and air quality), Open-Elevation, sunrise-sunset.org, and Nominatim APIs are free and require no API key. Only the FAA NOTAM API and NOAA GFS model may require credentials via `SKYNAV_FAA_API_KEY` and `SKYNAV_NOAA_API_KEY` environment variables respectively.
- The MCP server runs as a standalone process and communicates with the CopilotKit agent over the standard MCP transport (stdio or SSE). Transport configuration is outside the scope of this feature.
- The Loire Valley operational area (approximate lat 47.0–47.5, lon 0.5–1.5) is the primary but not exclusive geographic scope — tools must work for any valid coordinates worldwide.
- Rate limiting for free APIs (especially Nominatim) is managed by the consuming agent's call frequency, not by the MCP server itself. The server surfaces rate-limit errors but does not implement retry logic.
- The OSM Overpass API query syntax for POI search uses standard `[amenity=*]` and `[leisure=*]` tag filters. The specific Overpass QL query construction is an implementation detail.
