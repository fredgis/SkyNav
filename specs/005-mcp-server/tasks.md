# Tasks: MCP Geospatial Tools Server

**Input**: Design documents from `/specs/005-mcp-server/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/mcp-tool-responses.md ✅, quickstart.md ✅

**Tests**: Included — plan.md Constitution Principle I mandates Spec-Driven TDD (red-green-refactor).

**Organization**: 5 phases per user request — Setup, Bootstrap + First Tool, Remaining Tools, Error Handling, Integration. Tasks annotated with user stories (US1–US5) from spec.md.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5)
- All file paths relative to repository root

### User Story Mapping

| Story | Priority | Scope | Tools |
|-------|----------|-------|-------|
| US1 | P1 | Weather and Wind Data for Flight Planning | `get-weather`, `get-wind-profile` |
| US2 | P1 | Airspace Safety: NOTAMs and Elevation | `get-notams`, `get-elevation` |
| US3 | P2 | Location Intelligence: Geocoding and POI Search | `geocode`, `search-pois` |
| US4 | P2 | Flight Window Planning: Sun Times and Air Quality | `get-sun-times`, `get-air-quality` |
| US5 | P1 | Server Lifecycle and Tool Discovery | Server bootstrap, 8-tool registration, test infra |

---

## Phase 1: Setup (Project Scaffold)

**Purpose**: Create the project skeleton, TypeScript config, Vitest setup, MSW test infrastructure, and shared types/utilities.

- [ ] T001 Create project directory structure per plan.md: `src/mcp-server/src/tools/`, `src/mcp-server/test/handlers/`
- [ ] T002 Create `src/mcp-server/package.json` with name `skynav-mcp`, type `module`, dependencies (`@modelcontextprotocol/sdk`, `zod`), devDependencies (`typescript`, `vitest`, `msw`, `@types/node`), scripts (`build`, `start`, `dev`, `test`, `test:watch`, `test:coverage`)
- [ ] T003 [P] Create `src/mcp-server/tsconfig.json` with strict mode, `noUncheckedIndexedAccess: true`, `module: "NodeNext"`, `target: "ES2022"`, no `any` types per Constitution Principle V
- [ ] T004 [P] Create `src/mcp-server/vitest.config.ts` referencing `test/setup.ts` as setupFiles, with globals enabled
- [ ] T005 [P] Create MSW global test setup in `src/mcp-server/test/setup.ts`: import `setupServer` from `msw/node`, start server in `beforeAll`, reset handlers in `afterEach`, close in `afterAll` per research R9
- [ ] T006 [P] Create `src/mcp-server/.env.example` with `SKYNAV_FAA_API_KEY` and `SKYNAV_USER_AGENT` template variables per quickstart.md
- [ ] T007 [P] Create shared types in `src/mcp-server/src/types.ts`: TypeScript interfaces for all 8 tool response shapes (WeatherResponse, WindProfileResponse, NotamResponse, GeocodeResponse, ElevationResponse, SunTimesResponse, AirQualityResponse, SearchPoisResponse) and ToolError per data-model.md and contracts/mcp-tool-responses.md

---

## Phase 2: Foundational (Server Bootstrap + HTTP Client + First Tool)

**Purpose**: Build the shared HTTP client, error helpers, server entry point, and the first tool (`get-weather`) to validate the full pipeline: Zod input → HTTP call → MCP response.

**⚠️ CRITICAL**: No tool implementation can begin until the HTTP client and error helpers are complete.

- [ ] T008 Create error response helpers in `src/mcp-server/src/errors.ts`: `makeErrorResponse(code, message, status?)` wrapping `{ error: { code, message, status } }` in MCP format `{ content: [{ type: "text", text: JSON.stringify(...) }] }`, with typed error codes: `VALIDATION_ERROR`, `UPSTREAM_ERROR`, `NETWORK_ERROR`, `INVALID_RESPONSE`, `MISSING_CREDENTIAL` per research R10
- [ ] T009 Write HTTP client tests in `src/mcp-server/src/http-client.test.ts` **(TDD RED)**: test `fetchJson<T>()` returns parsed JSON on success, test default `User-Agent: SkyNav/1.0 (skynav-mcp)` header is sent, test timeout via `AbortSignal.timeout()`, test throws typed `ApiError` on HTTP 4xx/5xx, test throws on non-JSON content-type response
- [ ] T010 Implement HTTP client in `src/mcp-server/src/http-client.ts` **(TDD GREEN)**: `fetchJson<T>(url, options?)` wrapping native `fetch()` with JSON content-type validation, HTTP error detection, network error wrapping, configurable timeout (default 10s), default User-Agent header per research R3
- [ ] T011 [P] Create OpenMeteo MSW handlers in `src/mcp-server/test/handlers/openmeteo.ts`: success handler for `https://api.open-meteo.com/v1/forecast` returning realistic weather JSON (current + hourly), success handler for pressure-level wind data at 925/850/700/500 hPa, success handler for air quality endpoint per research R4/R5
- [ ] T012 Create server entry point in `src/mcp-server/src/index.ts`: instantiate `McpServer` with name `skynav-mcp` and version, configure `StdioServerTransport`, export server instance for testing per research R1
- [ ] T013 [US1] Write get-weather tests in `src/mcp-server/src/tools/weather.test.ts` **(TDD RED)**: test returns current conditions (temperature_c, wind_speed_kmh, wind_direction_deg, precipitation_mm) and 24-hour hourly forecast, test rejects latitude > 90 or longitude > 180 with validation error, test returns typed error on upstream API failure (503), test MCP response format `{ content: [{ type: "text", text }] }` per spec US1 acceptance scenarios
- [ ] T014 [US1] Implement get-weather tool in `src/mcp-server/src/tools/weather.ts` **(TDD GREEN)**: define Zod input schema with `latitude.describe()` and `longitude.describe()` annotations, call OpenMeteo API `https://api.open-meteo.com/v1/forecast` with `current` and `hourly` params per research R4, map response to WeatherResponse, register via `server.tool()` in index.ts

**Checkpoint**: First tool pipeline validated — `get-weather` accepts Zod-validated input, calls mocked OpenMeteo, returns MCP-formatted JSON.

---

## Phase 3: Remaining Tools (TDD Red-Green per Tool)

**Purpose**: Implement the remaining 7 geospatial tools, each following the TDD red-green-refactor cycle. Tools are grouped by user story and ordered by dependency chain from plan.md.

### US1 — Wind Profile (completes Weather and Wind story)

- [ ] T015 [P] [US1] Write get-wind-profile tests in `src/mcp-server/src/tools/wind-profile.test.ts` **(TDD RED)**: test returns wind data at 4 pressure levels (925, 850, 700, 500 hPa) with altitude_m, wind_speed_kmh, wind_direction_deg per spec US1 scenario 2, test rejects invalid coordinates, test returns typed error on upstream failure
- [ ] T016 [US1] Implement get-wind-profile tool in `src/mcp-server/src/tools/wind-profile.ts` **(TDD GREEN)**: define Zod input schema with `.describe()`, query OpenMeteo pressure-level endpoint with `wind_speed_925hPa,wind_direction_925hPa,...` params per research R5, map pressure levels to approximate altitudes (925→750m, 850→1500m, 700→3000m, 500→5500m), register in index.ts

### US2 — Elevation

- [ ] T017 [P] Create Open-Elevation MSW handler in `src/mcp-server/test/handlers/elevation.ts`: success handler for `https://api.open-elevation.com/api/v1/lookup` returning elevation JSON
- [ ] T018 [P] [US2] Write get-elevation tests in `src/mcp-server/src/tools/elevation.test.ts` **(TDD RED)**: test returns elevation_m, latitude, longitude for valid coordinates, test rejects invalid coordinates, test returns typed error on upstream failure, test handles ocean coordinates (elevation ≤ 0) per spec edge cases
- [ ] T019 [US2] Implement get-elevation tool in `src/mcp-server/src/tools/elevation.ts` **(TDD GREEN)**: define Zod input schema with `.describe()`, call Open-Elevation API per research, map response to ElevationResponse, register in index.ts

### US2 — NOTAMs

- [ ] T020 [P] Create FAA NOTAM MSW handler in `src/mcp-server/test/handlers/faa.ts`: success handler for `https://external-api.faa.gov/notamapi/v1/notams` returning realistic NOTAM JSON, empty response handler, 401 unauthorized handler per research R6
- [ ] T021 [P] [US2] Write get-notams tests in `src/mcp-server/src/tools/notams.test.ts` **(TDD RED)**: test returns list of NOTAMs with id, text, effectiveStart/End, altitude bounds per contracts, test returns empty list when no active NOTAMs (not an error) per spec US2 scenario 2, test rejects invalid bounding box (min > max), test missing `SKYNAV_FAA_API_KEY` returns MISSING_CREDENTIAL error per spec US2 scenario 4, test validates bounding box diagonal < 500 km per data-model.md cross-field validation
- [ ] T022 [US2] Implement get-notams tool in `src/mcp-server/src/tools/notams.ts` **(TDD GREEN)**: define Zod input schema with bounding box fields, startDate, endDate, optional altitude bounds with `.describe()`, check `SKYNAV_FAA_API_KEY` env var, convert bounding box to center + radius for FAA API, add `client_id` header, parse NOTAM response per research R6, register in index.ts

### US3 — Geocoding

- [ ] T023 [P] Create Nominatim MSW handler in `src/mcp-server/test/handlers/nominatim.ts`: success handler for forward geocoding (`/search`), success handler for reverse geocoding (`/reverse`), 429 rate-limit handler per research R7
- [ ] T024 [P] [US3] Write geocode tests in `src/mcp-server/src/tools/geocode.test.ts` **(TDD RED)**: test forward mode resolves "Amboise, France" to coords near (47.413, 0.985), test reverse mode returns display name for coordinates, test rejects forward mode without query, test rejects reverse mode without lat/lon, test User-Agent header `SkyNav/1.0 (skynav-mcp)` included on every request per spec FR-006, test MCP response format per contracts
- [ ] T025 [US3] Implement geocode tool in `src/mcp-server/src/tools/geocode.ts` **(TDD GREEN)**: define Zod input with `mode` enum (`forward` | `reverse`), conditional `query` / `latitude` + `longitude` with `.describe()` and cross-field validation per data-model.md, call Nominatim `/search` or `/reverse` with `format=jsonv2&limit=1`, ensure User-Agent header per research R7, register in index.ts

### US3 — POI Search

- [ ] T026 [P] Create Overpass MSW handler in `src/mcp-server/test/handlers/overpass.ts`: success handler for `https://overpass-api.de/api/interpreter` returning POI elements JSON, empty results handler per research R8
- [ ] T027 [P] [US3] Write search-pois tests in `src/mcp-server/src/tools/search-pois.test.ts` **(TDD RED)**: test returns POIs with name, type, latitude, longitude, distance_m within search radius, test empty results return `{ pois: [] }` (not error) per spec edge cases, test rejects invalid coordinates, test results are filtered by amenity/leisure tag per spec US3 scenario 4, test Haversine distance calculation accuracy
- [ ] T028 [US3] Implement search-pois tool in `src/mcp-server/src/tools/search-pois.ts` **(TDD GREEN)**: define Zod input with latitude, longitude, radiusMeters (min 100, max 50000, default 5000), tag with `.describe()` per data-model.md, construct Overpass QL query with `[amenity="{tag}"]` and `[leisure="{tag}"]` around filter per research R8, compute Haversine distance per POI, register in index.ts

### US4 — Sun Times

- [ ] T029 [P] Create sunrise-sunset.org MSW handler in `src/mcp-server/test/handlers/sunrise-sunset.ts`: success handler for `https://api.sunrise-sunset.org/json` returning sun times JSON per research
- [ ] T030 [P] [US4] Write get-sun-times tests in `src/mcp-server/src/tools/sun-times.test.ts` **(TDD RED)**: test returns dawn, sunrise, solarNoon, sunset, dusk as ISO timestamps, test chronological order invariant dawn < sunrise < solarNoon < sunset < dusk per data-model.md, test optional date parameter defaults to today, test rejects invalid coordinates, test upstream error returns typed error per spec US4 scenario 4
- [ ] T031 [US4] Implement get-sun-times tool in `src/mcp-server/src/tools/sun-times.ts` **(TDD GREEN)**: define Zod input with latitude, longitude, optional date with `.describe()` per data-model.md, call sunrise-sunset.org API with `formatted=0` for ISO output, map response to SunTimesResponse, register in index.ts

### US4 — Air Quality

- [ ] T032 [P] [US4] Write get-air-quality tests in `src/mcp-server/src/tools/air-quality.test.ts` **(TDD RED)**: test returns pm2_5, pm10, aqi values, test rejects invalid coordinates, test upstream error returns typed error, test reuses OpenMeteo MSW handler from `test/handlers/openmeteo.ts`
- [ ] T033 [US4] Implement get-air-quality tool in `src/mcp-server/src/tools/air-quality.ts` **(TDD GREEN)**: define Zod input with latitude, longitude with `.describe()`, call OpenMeteo Air Quality API endpoint per research, map response to AirQualityResponse with pm2_5, pm10, aqi fields, register in index.ts

**Checkpoint**: All 8 tools implemented with passing TDD tests and MSW-mocked HTTP.

---

## Phase 4: Error Handling + Edge Cases

**Purpose**: Harden every tool's error paths. Each error test uses `mockServer.use()` to override success handlers with failure scenarios per the MSW per-test override pattern (research R9).

- [ ] T034 [P] Add HTTP client edge case tests to `src/mcp-server/src/http-client.test.ts`: test network timeout returns typed `NETWORK_ERROR`, test HTML response body (non-JSON content-type) returns `INVALID_RESPONSE` error, test connection refused returns `NETWORK_ERROR`, test HTTP 429 response preserves status code in `ApiError`
- [ ] T035 [P] [US1] Add upstream error tests to `src/mcp-server/src/tools/weather.test.ts`: test OpenMeteo 503 returns `UPSTREAM_ERROR` with status 503, test network timeout returns `NETWORK_ERROR`
- [ ] T036 [P] [US1] Add data unavailability test to `src/mcp-server/src/tools/wind-profile.test.ts`: test NOAA/OpenMeteo returns empty pressure-level data → typed error with `UPSTREAM_ERROR` code per spec edge case
- [ ] T037 [P] [US2] Add credential and validation error tests to `src/mcp-server/src/tools/notams.test.ts`: test expired/invalid API key (upstream 401/403) returns `UPSTREAM_ERROR` with actionable message per spec edge case, test bounding box spanning > 500 km diagonal returns `VALIDATION_ERROR` per data-model.md
- [ ] T038 [P] [US3] Add Nominatim rate-limit test to `src/mcp-server/src/tools/geocode.test.ts`: test HTTP 429 from Nominatim returns `UPSTREAM_ERROR` with status 429 and clear rate-limit message per spec edge case
- [ ] T039 [P] [US3] Add User-Agent compliance test to `src/mcp-server/src/tools/geocode.test.ts`: verify every Nominatim request includes `User-Agent: SkyNav/1.0 (skynav-mcp)` header per FR-006/SC-007
- [ ] T040 [P] [US3] Add empty results edge case test to `src/mcp-server/src/tools/search-pois.test.ts`: test no matching POIs returns `{ pois: [] }` (not error) per spec edge case
- [ ] T041 [P] [US2] Add empty NOTAMs edge case test to `src/mcp-server/src/tools/notams.test.ts`: test no active NOTAMs returns `{ notams: [] }` (not error) per spec US2 scenario 2
- [ ] T042 [P] [US2] Add ocean coordinates test to `src/mcp-server/src/tools/elevation.test.ts`: test coordinates in the ocean return elevation ≤ 0 without error per spec edge case
- [ ] T043 [P] [US4] Add no-monitoring-station test to `src/mcp-server/src/tools/air-quality.test.ts`: test location with no nearby monitoring data returns available data or typed error per spec edge case

**Checkpoint**: All error codes (VALIDATION_ERROR, UPSTREAM_ERROR, NETWORK_ERROR, INVALID_RESPONSE, MISSING_CREDENTIAL) tested across tool suite.

---

## Phase 5: Integration Tests + Validation

**Purpose**: Verify server lifecycle, tool discovery, cross-tool consistency, and end-to-end quickstart per spec US5 acceptance scenarios.

- [ ] T044 [US5] Write server lifecycle test in `src/mcp-server/src/index.test.ts`: verify McpServer instance registers exactly 8 tools by name (`get-weather`, `get-wind-profile`, `get-notams`, `geocode`, `get-elevation`, `get-sun-times`, `get-air-quality`, `search-pois`) per spec US5 scenario 1 and FR-001
- [ ] T045 [P] [US5] Write tool discovery test in `src/mcp-server/src/index.test.ts`: verify each tool's schema includes input parameter names, types, constraints, and `.describe()` annotations per spec US5 scenario 2 and FR-011
- [ ] T046 [P] [US5] Write MCP response format consistency test in `src/mcp-server/src/index.test.ts`: invoke each tool with valid inputs and verify response shape `{ content: [{ type: "text", text: string }] }` where text is valid JSON per spec FR-012 and SC-003
- [ ] T047 [P] [US5] Write environment variable compliance test in `src/mcp-server/src/index.test.ts`: verify all credential references use `SKYNAV_` prefix, no hardcoded secrets in source files per spec FR-014/SC-005/Constitution Principle II
- [ ] T048 [US5] Run full test suite with coverage: execute `npm test -- --coverage`, verify all tests pass with zero real network calls (MSW only) per spec SC-005, verify coverage meets project baseline
- [ ] T049 Validate quickstart.md instructions end-to-end: run `npm install`, `npm run build`, `npm start` on clean checkout per quickstart.md, verify server starts and registers tools within 60 seconds per SC-004

**Checkpoint**: All 8 tools discoverable, all responses consistent, full test suite green, quickstart validated.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 — **BLOCKS all tool implementations**
- **Remaining Tools (Phase 3)**: Depends on Phase 2 (http-client, errors.ts, index.ts, MSW setup)
- **Error Handling (Phase 4)**: Depends on Phase 3 (extends existing test files)
- **Integration (Phase 5)**: Depends on Phase 3 (all 8 tools must be registered)

### User Story Dependencies

- **US5 (P1)**: Spans Phases 1–2 (infrastructure) and Phase 5 (lifecycle validation)
- **US1 (P1)**: Phase 2 (get-weather) + Phase 3 (get-wind-profile) — foundation for everything
- **US2 (P1)**: Phase 3 — independent of US1 tools after Phase 2 completes
- **US3 (P2)**: Phase 3 — independent of US1/US2 after Phase 2 completes
- **US4 (P2)**: Phase 3 — independent of US1/US2/US3 after Phase 2 completes

### Tool Independence in Phase 3

After Phase 2 completes, the 7 remaining tools are **independent of each other** — each has its own source file, test file, and MSW handler. They can be implemented in any order or in parallel.

---

## Parallel Execution Examples

### Phase 1: Setup

```
Sequential: T001 → T002
Parallel after T002: T003 ∥ T004 ∥ T005 ∥ T006 ∥ T007
```

### Phase 2: Foundational

```
Sequential: T008 → T009 → T010 (error helpers → http-client RED → GREEN)
Parallel after T010: T011 ∥ T012
Sequential after T011 + T012: T013 → T014 (weather RED → GREEN)
```

### Phase 3: Remaining Tools

```
After Phase 2 completes, all tool groups are independent.
Within each tool group: MSW handler + test (RED) can run in parallel, then impl (GREEN).

Wind:             T015 → T016
Elevation:        T017 ∥ T018 → T019
NOTAMs:           T020 ∥ T021 → T022
Geocode:          T023 ∥ T024 → T025
POIs:             T026 ∥ T027 → T028
Sun Times:        T029 ∥ T030 → T031
Air Quality:      T032 → T033

Maximum parallelism (7 tools simultaneously):
T015 ∥ T017+T018 ∥ T020+T021 ∥ T023+T024 ∥ T026+T027 ∥ T029+T030 ∥ T032
```

### Phase 4: Error Handling

```
All tasks are parallel (each extends a different test file):
T034 ∥ T035 ∥ T036 ∥ T037 ∥ T038 ∥ T039 ∥ T040 ∥ T041 ∥ T042 ∥ T043
```

### Phase 5: Integration

```
Parallel: T044 ∥ T045 ∥ T046 ∥ T047
Sequential: T048 (full suite) → T049 (quickstart validation)
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 Only)

1. Complete Phase 1: Setup (T001–T007)
2. Complete Phase 2: Bootstrap + get-weather (T008–T014)
3. **STOP and VALIDATE**: Run `npm test` → verify get-weather returns valid MCP response with mocked OpenMeteo data
4. MVP is functional — one tool validates the entire pipeline (Zod → HTTP → MCP response)

### Incremental Delivery

1. Setup + Foundational → **Pipeline validated with get-weather**
2. **US1**: Add get-wind-profile → Weather and wind story complete
3. **US2**: Add get-elevation + get-notams → Airspace safety story complete
4. **US3**: Add geocode + search-pois → Location intelligence story complete
5. **US4**: Add get-sun-times + get-air-quality → Flight window story complete
6. **Error handling**: Harden all error paths (Phase 4)
7. **Integration**: Full lifecycle validation (Phase 5)

### Suggested MVP Scope

**Phase 2 alone** (tasks T001–T014) delivers a working MCP server with one tool (`get-weather`) that demonstrates the complete pipeline. This is sufficient for:
- Validating the MCP SDK integration pattern
- Confirming Zod input validation works with `server.tool()`
- Testing the shared HTTP client abstraction
- Verifying MSW mocking infrastructure
- Connecting to CopilotKit for an initial demo

---

## Notes

- All tools in individual files under `src/mcp-server/src/tools/` per plan.md structure
- Tests co-located: `weather.ts` → `weather.test.ts` per Constitution Principle IV
- All config via `SKYNAV_*` env vars per Constitution Principle II — no hardcoded secrets
- Every Zod field MUST have `.describe()` annotation for LLM tool selection (FR-011)
- Every tool response MUST use `{ content: [{ type: "text", text: JSON.stringify(data) }] }` format (FR-012)
- Errors returned as MCP responses, never thrown as unstructured exceptions (FR-013)
- `User-Agent: SkyNav/1.0 (skynav-mcp)` on all HTTP requests, required by Nominatim policy (FR-006)
- OpenMeteo MSW handler shared by 3 tools: get-weather, get-wind-profile, get-air-quality
- Commit after each tool's RED→GREEN cycle for clean git history
