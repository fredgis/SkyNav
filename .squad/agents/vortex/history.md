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
