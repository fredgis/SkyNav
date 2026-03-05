# Implementation Plan: MCP Geospatial Tools Server

**Branch**: `005-mcp-server` | **Date**: 2026-03-05 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/005-mcp-server/spec.md`

## Summary

Build a TypeScript MCP server (named `skynav-mcp`) that registers 8 geospatial tools via the Model Context Protocol using `@modelcontextprotocol/sdk`. Each tool accepts Zod-validated inputs with `.describe()` annotations, calls an external geospatial API (OpenMeteo, NOAA, FAA, Nominatim, Open-Elevation, sunrise-sunset.org, OSM Overpass), and returns structured JSON in the MCP response format `{ content: [{ type: "text", text: JSON.stringify(data) }] }`. All HTTP interactions are abstracted behind a shared client, and all tests use MSW to mock external APIs with zero real network calls.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20+
**Primary Dependencies**: `@modelcontextprotocol/sdk`, `zod`, `node-fetch` (or native `fetch`)
**Storage**: N/A — stateless server; no persistence
**Testing**: Vitest with MSW (Mock Service Worker) for HTTP mocking
**Target Platform**: Node.js (stdio or SSE transport for MCP protocol)
**Project Type**: MCP server (standalone process consumed by CopilotKit agent)
**Performance Goals**: < 2s tool response time for well-behaved upstream APIs
**Constraints**: No `any` types; strict TypeScript; all credentials via `SKYNAV_*` env vars
**Scale/Scope**: 8 tools, 8 external APIs, single-process server

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Evidence |
|---|-----------|--------|----------|
| I | Spec-Driven TDD | ✅ PASS | Plan references spec.md; tasks will enforce red-green-refactor; Vitest tests written before tool implementations |
| II | No Hardcoded Secrets | ✅ PASS | FAA key via `SKYNAV_FAA_API_KEY`; wind data via OpenMeteo (no key needed); no credentials in source; `.env` in `.gitignore` |
| III | Data Contract Alignment | ✅ PASS | Zod schemas for tool inputs/outputs align with MCP response format; field names match downstream Eventhouse columns where applicable |
| IV | Co-located Tests | ✅ PASS | Test files adjacent to tool implementations: `tools/weather.ts` → `tools/weather.test.ts` |
| V | Strict Typing | ✅ PASS | `tsconfig.json` with `strict: true`, `noUncheckedIndexedAccess: true`; no `any`; Zod validation on all external data |
| VI | Realistic Simulation | N/A | Not applicable — MCP server consumes real APIs, does not simulate data |
| VII | Async-First | ✅ PASS | All tool handlers are `async`; HTTP calls use `async`/`await`; no blocking I/O |

**Gate Result**: ALL APPLICABLE PRINCIPLES PASS — proceed to Phase 0.

## Project Structure

### Documentation (this feature)

```text
specs/005-mcp-server/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── mcp-tool-responses.md  # Tool response shapes
└── tasks.md             # Phase 2 output (created by /speckit.tasks)
```

### Source Code (repository root)

```text
src/mcp-server/
├── package.json              # Dependencies, scripts (build, test, start)
├── tsconfig.json             # Strict TypeScript configuration
├── vitest.config.ts          # Vitest setup with MSW global setup
├── src/
│   ├── index.ts              # Entry point: create McpServer, register tools, start transport
│   ├── http-client.ts        # Shared HTTP client with error handling, User-Agent header
│   ├── errors.ts             # Typed error response helpers (ApiError, ValidationError)
│   ├── types.ts              # Shared TypeScript interfaces and Zod base schemas
│   └── tools/
│       ├── weather.ts        # get-weather tool (OpenMeteo)
│       ├── weather.test.ts   # Co-located test
│       ├── wind-profile.ts   # get-wind-profile tool (NOAA GFS)
│       ├── wind-profile.test.ts
│       ├── notams.ts         # get-notams tool (FAA NOTAM API)
│       ├── notams.test.ts
│       ├── geocode.ts        # geocode tool (Nominatim)
│       ├── geocode.test.ts
│       ├── elevation.ts      # get-elevation tool (Open-Elevation)
│       ├── elevation.test.ts
│       ├── sun-times.ts      # get-sun-times tool (sunrise-sunset.org)
│       ├── sun-times.test.ts
│       ├── air-quality.ts    # get-air-quality tool (OpenMeteo AQI)
│       ├── air-quality.test.ts
│       ├── search-pois.ts    # search-pois tool (OSM Overpass)
│       └── search-pois.test.ts
├── test/
│   ├── setup.ts              # MSW server setup (beforeAll/afterAll/afterEach)
│   └── handlers/
│       ├── openmeteo.ts      # MSW handlers for OpenMeteo weather + AQI
│       ├── noaa.ts           # MSW handlers for NOAA GFS
│       ├── faa.ts            # MSW handlers for FAA NOTAM
│       ├── nominatim.ts      # MSW handlers for Nominatim
│       ├── elevation.ts      # MSW handlers for Open-Elevation
│       ├── sunrise-sunset.ts # MSW handlers for sunrise-sunset.org
│       └── overpass.ts       # MSW handlers for OSM Overpass
└── .env.example              # Template for SKYNAV_* environment variables
```

**Structure Decision**: Single-project layout under `src/mcp-server/` with co-located tests (Constitution Principle IV). Each tool has its own file and adjacent test file in `src/tools/`. MSW handlers are shared test infrastructure in `test/handlers/`, separate from source code since they serve as reusable fixtures across multiple test files.

## Tool Implementation Order

Tools are ordered by dependency chain and priority:

| Phase | Tool | Depends On | Priority | Rationale |
|-------|------|-----------|----------|-----------|
| 1 | Server bootstrap + `http-client` | — | P0 | Foundation for all tools |
| 2 | `get-weather` | http-client | P1 | Simplest API; validates the full tool → HTTP → response pipeline |
| 3 | `get-wind-profile` | http-client | P1 | Similar pattern to weather; critical for flight planning |
| 4 | `get-elevation` | http-client | P1 | Simple API; no auth required |
| 5 | `geocode` | http-client | P2 | Forward + reverse modes; requires User-Agent header |
| 6 | `get-notams` | http-client | P1 | Requires auth (`SKYNAV_FAA_API_KEY`); bounding box + date filtering |
| 7 | `get-sun-times` | http-client | P2 | Simple API; no auth |
| 8 | `get-air-quality` | http-client | P2 | Same API host as weather (OpenMeteo) |
| 9 | `search-pois` | http-client | P2 | Most complex query construction (Overpass QL) |

## HTTP Client Abstraction

All tools share a single HTTP client (`http-client.ts`) that provides:

- **Typed fetch wrapper**: `fetchJson<T>(url, options?)` — parses JSON, validates content-type
- **Error handling**: Detects non-JSON responses (HTML error pages), HTTP errors (4xx/5xx), and network failures
- **User-Agent header**: All requests include `User-Agent: SkyNav/1.0 (skynav-mcp)` (required by Nominatim policy, good practice for all APIs)
- **Timeout**: Configurable per-request timeout with a sensible default (10s)
- **No retry logic**: Rate-limit errors (429) are surfaced as typed errors; retry is the caller's responsibility (per spec assumptions)

## Error Handling Strategy

All errors are returned as MCP-formatted responses, never thrown as unstructured exceptions:

```typescript
// Success
{ content: [{ type: "text", text: JSON.stringify(data) }] }

// Error
{ content: [{ type: "text", text: JSON.stringify({ error: { code: "UPSTREAM_ERROR", message: "..." } }) }] }
```

Error categories:
1. **Validation errors**: Caught by Zod before any HTTP call (e.g., lat > 90)
2. **Upstream HTTP errors**: 4xx/5xx from external APIs → typed error with status code
3. **Network errors**: Connection refused, timeout → typed error with `NETWORK_ERROR` code
4. **Content-type mismatch**: HTML response when JSON expected → typed error with `INVALID_RESPONSE` code
5. **Missing credentials**: Required env var not set → typed error with `MISSING_CREDENTIAL` code

## MSW Handler Patterns

Each external API has a dedicated MSW handler file in `test/handlers/`:

- **Success handlers**: Return realistic JSON matching the actual API response shape
- **Error handlers**: Used per-test via `mockServer.use()` to override success handlers with 4xx/5xx/timeout responses
- **Global setup**: `test/setup.ts` starts MSW server in `beforeAll`, resets handlers in `afterEach`, closes in `afterAll`
- All handlers are imported into individual test files, not globally, for explicit test dependencies

## Complexity Tracking

No violations detected — no entries required.
