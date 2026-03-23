# SkyNav Development Guidelines

Auto-generated from all feature plans. Last updated: 2026-03-05

## Active Technologies
- TypeScript 5.x, Node.js 20+ + `@modelcontextprotocol/sdk`, `zod`, `node-fetch` (or native `fetch`) (005-mcp-server)
- N/A — stateless server; no persistence (005-mcp-server)

- Python 3.11+ + Pydantic v2, pydantic-settings, azure-eventhub (async), PyYAML (001-iot-telemetry-simulator)

## Project Structure

```text
src/
tests/
```

## Commands

cd src; pytest; ruff check .

## Code Style

Python 3.11+: Follow standard conventions

## Recent Changes
- 005-mcp-server: Added TypeScript 5.x, Node.js 20+ + `@modelcontextprotocol/sdk`, `zod`, `node-fetch` (or native `fetch`)

- 001-iot-telemetry-simulator: Added Python 3.11+ + Pydantic v2, pydantic-settings, azure-eventhub (async), PyYAML

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
