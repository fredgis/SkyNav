# SkyNav MCP Servers

Three TypeScript MCP servers providing fleet telemetry, ontology access, and external weather/wind data for the SkyNav hot air balloon fleet management platform.

## Architecture

```
src/mcp-servers/
├── skynav-data/          # Fleet telemetry & flight planning (7 tools)
│   ├── index.ts          # Server entry point
│   ├── kql-executor.ts   # Azure Data Explorer client
│   └── tools/            # Tool implementations
├── skynav-ontology/      # Fabric IQ ontology access (5 tools)
│   ├── index.ts          # Server entry point
│   ├── fabric-iq-client.ts  # Fabric IQ REST API client
│   └── tools/            # Tool implementations
└── skynav-wind/          # Open-Meteo weather + wind data (4 tools)
    ├── index.ts          # Server entry point
    └── tools/            # Tool implementations
```

## skynav-data (7 tools)

**Environment Variables:**
- `SKYNAV_EVENTHOUSE_CLUSTER_URL` — Azure Data Explorer cluster URL
- `SKYNAV_EVENTHOUSE_DATABASE` — Eventhouse database name

**Tools:**

1. **get_fleet_status** — Latest position and status for all balloons
   - Input: (empty)
   - KQL: `balloon_telemetry | summarize arg_max(timestamp, *) by balloon_id`

2. **get_balloon_detail** — Full telemetry history for one balloon
   - Input: `{ balloon_id: string }`
   - Returns: Last 10 readings with all 14 fields

3. **get_flight_history** — GPS trace for map polyline
   - Input: `{ balloon_id: string, hours?: number }`
   - Returns: Time-ordered positions (lat/lon/altitude/timestamp)

4. **get_active_alerts** — Active warning/critical alerts
   - Input: `{ balloon_id?: string }`
   - Returns: Alerts from `flight_alerts` table

5. **recommend_landing_site** — Optimal landing sites ranked by safety
   - Input: `{ latitude, longitude, altitude_m, wind_speed_kmh }`
   - Returns: Sites with distance, safety score, wind compatibility

6. **plan_flight** — Create flight plan with flyability score (0-100)
   - Input: `{ departure_location, passenger_count, preferred_date }`
   - Orchestrates: geocoding + weather + wind + ontology + NOTAMs

7. **get_notams** — Active NOTAMs in a bounding box
   - Input: `{ bbox: {north, south, east, west}, altitude_m? }`
   - Returns: GeoJSON polygons with effective dates

## skynav-ontology (5 tools)

**Environment Variables:**
- `SKYNAV_ONTOLOGY_API_URL` — Fabric Knowledge Graph item URL (e.g. `.../workspaces/{wsId}/items/{itemId}`)
- `SKYNAV_ONTOLOGY_NAME` — Ontology name

**Entities:** Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow

**Tools:**

1. **get_entities** — List entities by type
   - Input: `{ entity_type?: "Balloon"|"Pilot"|... }`
   - Returns all entities or filtered by type

2. **get_entity_detail** — Full entity with properties/relationships/measures
   - Input: `{ entity_type: string, entity_id: string }`

3. **get_relationships** — Relationship graph with cardinality
   - Input: `{ source_type?: string, target_type?: string }`

4. **search_ontology** — Full-text search across entities
   - Input: `{ query: string, entity_type?: string }`

5. **check_restricted_zones** — Route intersection check
   - Input: `{ route_geojson: LineString, altitude_m: number }`
   - Returns: `{ status: "CLEAR"|"VIOLATION", violations: RestrictedZone[] }`

**Caching:** 5-minute TTL for entities/relationships, no cache for search

## skynav-wind (4 tools)

**No environment variables required** — uses public Open-Meteo GFS API

**Altitude → Pressure Level Mapping:**
- 200m → 1000hPa
- 500m → 950hPa
- 800m → 925hPa
- 1200m → 850hPa

**Tools:**

1. **get_current_weather** — Current external weather at one point
   - Input: `{ latitude, longitude }`
   - Returns: Temperature, humidity, pressure, wind speed, wind direction

2. **get_wind_grid** — Gridded wind vectors for map particles
   - Input: `{ bbox: {north, south, east, west}, altitude_m?, resolution? }`
   - Returns: 2D grid of {lat, lon, u, v, speed_kmh, direction_deg}

3. **get_wind_at_altitude** — Wind profile at 4 altitude levels
   - Input: `{ latitude, longitude }`
   - Returns: Wind at 200m, 500m, 800m, 1200m

4. **get_wind_forecast** — 24-hour wind evolution at one point
   - Input: `{ latitude, longitude, altitude_m? }`
   - Returns: Hourly speed/direction for next 24 hours

## Development

### Build
```bash
npm run build
```

### Type Check
```bash
npm run typecheck
```

### Test (Vitest + MSW)
```bash
npm test              # Run once with coverage
npm run test:watch    # Watch mode
```

### Test Coverage
- All tools have Vitest tests with MSW HTTP mocking
- Zod schema validation tests (success and error paths)
- Located in `tools/__tests__/*.test.ts` alongside implementation

## TypeScript Standards

- **Strict mode enabled** — `noUncheckedIndexedAccess: true`
- **No `any` types** — use `unknown` with type guards
- **Zod validation** — `.describe()` on every field for LLM tool selection
- **ESM modules** — `.js` extensions in imports (NodeNext resolution)

## MCP Tool Pattern

```typescript
import { z } from "zod";

export const myToolSchema = z.object({
  field: z.string().describe("Clear description for LLMs"),
});

export async function myTool(
  input: z.infer<typeof myToolSchema>
): Promise<{ result: unknown }> {
  // Implementation
  return { result };
}
```

Register in `index.ts`:
```typescript
server.tool("my_tool", myToolSchema, async (input) => {
  const result = await myTool(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});
```

## Running Servers

Each server runs as a standalone MCP server over stdio:

```bash
node dist/skynav-data/index.js
node dist/skynav-ontology/index.js
node dist/skynav-wind/index.js
```

Configure in MCP client (e.g., `.vscode/mcp.json`):
```json
{
  "mcpServers": {
    "skynav-data": {
      "command": "node",
      "args": ["dist/skynav-data/index.js"],
      "env": {
        "SKYNAV_EVENTHOUSE_CLUSTER_URL": "https://...",
        "SKYNAV_EVENTHOUSE_DATABASE": "skynav"
      }
    }
  }
}
```

## Authentication

- **KqlExecutor**: Uses `DefaultAzureCredential` (Azure CLI, Managed Identity, or environment variables)
- **FabricIqClient**: Uses `DefaultAzureCredential` with Power BI scope
- **Wind tools**: No authentication (public API)

## Dependencies

```json
{
  "@azure/data-explorer": "^6.0.0",
  "@azure/identity": "^4.2.0",
  "@modelcontextprotocol/sdk": "^1.0.0",
  "zod": "^3.22.0"
}
```

## Project Structure

```
17 tools across 3 servers:
  ✓ skynav-data: 7 tools (KQL + external APIs)
  ✓ skynav-ontology: 5 tools (Fabric IQ REST API)
  ✓ skynav-wind: 4 tools (Open-Meteo weather + wind)
  
Infrastructure:
  ✓ KqlExecutor (Azure Data Explorer client)
  ✓ FabricIqClient (5-min cache, DefaultAzureCredential)
  
Tests:
  ✓ 5 test files (Vitest + MSW)
  ✓ Schema validation + success/error paths
```
