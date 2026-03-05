# Stratos — History

## Learnings

- Project: SkyNav — hot air balloon fleet management with real-time telemetry
- Stack: TypeScript MCP server with @modelcontextprotocol/sdk, Zod validation, Vitest/MSW
- 8 geospatial tools to implement, each following: Zod input → fetchJson() → map response → server.tool()
- Specs in `specs/005-mcp-server/`: data-model.md for field types, contracts/mcp-tool-responses.md for response shapes
- All tools registered via `server.tool(name, zodSchema, handler)` in src/mcp-server/src/index.ts
- Shared HTTP client: `fetchJson<T>()` in src/mcp-server/src/http-client.ts
- Error helpers: `makeErrorResponse()` in src/mcp-server/src/errors.ts
- Constitution Principle V: strict TypeScript, no `any`, Zod for external data
- User: flthibau
