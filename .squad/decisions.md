# Squad Decisions

## Active Decisions

### Phase 4: Edge-case test coverage approach

**Author:** Vortex  
**Date:** 2025-07-25  
**Status:** Implemented

#### Context

Phase 4 (T034-T043) required error handling and edge case tests across 8 test files. After auditing existing coverage, 7 of 10 tasks were already fully covered by tests written during earlier phases.

#### Key Decisions

1. **Test at the tool layer, not the HTTP client layer.** The weather NETWORK_ERROR test was rewritten to use `callWeatherTool` + `HttpResponse.error()` instead of directly calling `fetchJson` with a short timeout. This tests the full error-wrapping chain (ApiError → makeErrorResponse → MCP content format).

2. **Use `HttpResponse.error()` for connection failure simulation.** This is the correct MSW pattern for triggering NETWORK_ERROR without introducing real delays. Avoid `setTimeout` delays in MSW handlers for timeout testing at the tool layer — they make tests slow and brittle.

3. **Both 401 and 403 must be tested for credential errors.** The NOTAM tool handles expired keys (401) and revoked keys (403) identically via UPSTREAM_ERROR, but both paths deserve explicit test coverage per spec.

#### Impact

- 50 total tests (was 48), all passing
- Affected files: weather.test.ts, notams.test.ts, geocode.test.ts

### Phase 5: Integration Test Strategy

**Author:** Vortex  
**Date:** 2025-07-25  
**Status:** Implemented

#### Context

Phase 5 (T044-T047) required strengthening integration tests in `src/mcp-server/src/index.test.ts`. Existing tests covered basic functionality but lacked comprehensive validation against spec requirements.

#### Key Decisions

1. **T044 — Explicit tool name matching:** Validates all 8 tool names (get-weather, get-wind-profile, get-notams, geocode, get-elevation, get-sun-times, get-air-quality, search-pois) per FR-001. Count alone doesn't catch typos or registration order issues.

2. **T045 — Schema constraint validation:** Also validates Zod constraints (min/max) on latitude/longitude fields per FR-011. `.describe()` descriptions alone are insufficient; constraints are critical for input validation.

3. **T046 — Format consistency across all tools:** Tests ALL 8 tools for `{ content: [{ type: "text", text: validJSON }] }` format per FR-012/SC-003. Testing one tool isn't enough.

4. **T047 — Static security compliance:** Source file scanning at test time with regex patterns for hardcoded secrets, API keys, and verification that all `process.env` access uses `SKYNAV_` prefix (except NODE_*) per FR-014/SC-005/Constitution Principle II.

5. **Use `import.meta.dirname` for path resolution:** More reliable than `__dirname` in ESM modules, resolves relative to test file location.

6. **Integration tests use full MCP client-server wiring:** `createTestClient()` helper uses `InMemoryTransport` to wire an MCP Client to the server, testing the complete protocol stack.

#### Impact

- 51 total tests (7 integration, 44 tool-specific), all passing
- Improved spec compliance traceability (each test documents task ID)
- Security compliance automated (no manual code review needed for secret detection)
- Affected files: `src/mcp-server/src/index.test.ts`

### Phase 5: Validation Results

**Author:** Stratos  
**Date:** 2025-03-05  
**Status:** Implemented

#### Context

Final validation phase before production deployment. Verified test coverage meets baseline and quickstart instructions work end-to-end.

#### Key Decisions

1. **Coverage baseline: 75% statements.** MCP server achieved 78.26% overall (77.67% branches, 93.75% functions, 78.26% lines), exceeding baseline across all metrics.

2. **Tool implementation coverage: 93.51%.** Excellent coverage on actual tool logic. Low-coverage areas (types.ts 0%, index.ts 87%, http-client.ts 100% statements) are acceptable:
   - types.ts: Type-only file, no executable code
   - index.ts: 4 uncovered lines are env var fallback defaults (non-critical)
   - http-client.ts: 100% statement, 2 uncovered branches in logging (non-critical)

3. **Quickstart validation end-to-end:** All steps from `specs/005-mcp-server/quickstart.md` verified on Windows:
   - `npm install` ✅
   - `npm run build` — Clean compile
   - `npm start` — Server starts in stdio mode, registers 8 tools
   - Startup time: < 5 seconds (vs SC-004 requirement of 60s)

4. **Production readiness:** MCP server meets all quality gates. Recommendation: ready for deployment.

#### Impact

- 51 tests, all green, 100% MSW-mocked (no real network calls)
- Build validated
- Startup performance verified
- Ready for Fabric data platform and React CopilotKit integration

## Governance

- All meaningful changes require team consensus
- Document architectural decisions here
- Keep history focused on work, decisions focused on direction
