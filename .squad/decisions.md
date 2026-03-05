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

## Governance

- All meaningful changes require team consensus
- Document architectural decisions here
- Keep history focused on work, decisions focused on direction
