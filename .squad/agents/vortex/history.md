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
