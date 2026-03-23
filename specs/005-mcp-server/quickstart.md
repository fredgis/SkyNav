# Quickstart: MCP Geospatial Tools Server

**Feature**: 005-mcp-server

## Prerequisites

- Node.js 20+
- npm (or pnpm)

## Setup

```bash
# Navigate to the MCP server project
cd SkyNav/src/mcp-server

# Install dependencies
npm install

# Build TypeScript
npm run build
```

## Run the Server

Start the MCP server in stdio transport mode (default):

```bash
npm start
```

The server registers 8 geospatial tools and waits for MCP protocol messages on stdin/stdout.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SKYNAV_FAA_API_KEY` | Only for `get-notams` | None | FAA NOTAM API client ID |
| `SKYNAV_USER_AGENT` | No | `SkyNav/1.0 (skynav-mcp)` | User-Agent header for all HTTP requests |

All other tools (weather, wind, elevation, geocoding, sun times, air quality, POIs) use free APIs that require no credentials.

## Development Mode

Run with auto-reload on file changes:

```bash
npm run dev
```

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run with coverage
npm run test:coverage
```

All tests use MSW to mock external HTTP APIs — no real network calls are made.

## Project Structure

```
src/mcp-server/
├── src/
│   ├── index.ts          # Server entry point
│   ├── http-client.ts    # Shared HTTP client
│   ├── errors.ts         # Error response helpers
│   ├── types.ts          # Shared types and schemas
│   └── tools/            # One file per tool + co-located test
├── test/
│   ├── setup.ts          # MSW server setup
│   └── handlers/         # MSW handlers per external API
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Connecting to CopilotKit

Configure CopilotKit to use the MCP server as a tool provider. The server exposes these 8 tools:

- `get-weather` — Current conditions and 24h forecast
- `get-wind-profile` — Wind at 4 altitude levels
- `get-notams` — Active aviation notices in an area
- `geocode` — Forward/reverse geocoding
- `get-elevation` — Terrain height at a point
- `get-sun-times` — Dawn/sunrise/sunset/dusk times
- `get-air-quality` — PM2.5, PM10, and AQI
- `search-pois` — Nearby points of interest
