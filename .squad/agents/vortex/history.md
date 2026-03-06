# Vortex — History

## Learnings

- Project: SkyNav — hot air balloon fleet management with real-time telemetry
- Stack: TypeScript MCP server with @modelcontextprotocol/sdk, Zod, Vitest/MSW
- Test infrastructure: MSW global setup in test/setup.ts, vitest.config.ts with globals
- TDD RED phase: write failing tests from spec.md acceptance scenarios
- All tool tests co-located: src/mcp-server/src/tools/*.test.ts
- Error codes: VALIDATION_ERROR, UPSTREAM_ERROR, NETWORK_ERROR, INVALID_RESPONSE, MISSING_CREDENTIAL
- Spec acceptance criteria in `specs/005-mcp-server/spec.md`
- Data validation rules in `specs/005-mcp-server/data-model.md`
- User: flthibau
- Phase 4 (T034-T043) edge case tests: most were already implemented in prior phases
- Gaps found and filled: T035 weather NETWORK_ERROR (rewrote to test through MCP tool, not fetchJson directly), T037 added 403 test for NOTAMs, T039 added reverse geocoding User-Agent compliance
- Pattern: always test error paths through the MCP tool layer (callTool → parseResponse) not at the http-client layer
- `HttpResponse.error()` is the preferred MSW way to simulate connection failures triggering NETWORK_ERROR
- 50 tests total across 10 files after Phase 4
- Phase 5 (T044-T047) integration tests strengthened: explicit tool name validation, constraint checking for lat/lon params, MCP format consistency tested across all 8 tools, source file scanning for hardcoded secrets
- Integration test patterns: use `createTestClient()` for full MCP client-server wiring via InMemoryTransport, verify schema constraints (min/max) not just descriptions, test all tools for format consistency not just one
- Security compliance: scan source files with regex for hardcoded API keys/secrets, verify SKYNAV_ prefix convention for all process.env access (except NODE_*)
- `import.meta.dirname` resolves to the test file's directory — use for reliable path resolution in integration tests
- 51 tests total (7 in index.test.ts, 44 in tool tests) — all passing after Phase 5

## Phase 5 Complete (2026-03-06T07:49:00Z)

All 4 Phase 5 integration tests delivered successfully:
- T044: Explicit tool name matching validation (all 8 tools named correctly)
- T045: Zod schema constraint checking (min/max on lat/lon parameters)
- T046: MCP response format consistency tested across all 8 tools
- T047: Security scanning for hardcoded credentials and SKYNAV_ env var compliance

51 tests total, all green. MCP server ready for production deployment and platform integration.
