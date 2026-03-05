---
name: "mcp-instructions"
description: "MCP server patterns: @modelcontextprotocol/sdk tool registration, Zod input schemas, KQL time-series query patterns for Eventhouse, Fabric IQ ontology YAML conventions, Vitest with msw for HTTP mocking, spec-kit TDD workflow"
applyTo: "**/*.{ts,kql,csl,yaml}"
---

## MCP Tool Registration

- Register tools via `server.tool(name, inputSchema, handler)` using `@modelcontextprotocol/sdk` — each tool is a standalone function with validated inputs
- Define input schemas with Zod `z.object()` and `.describe()` on every field — LLMs rely on descriptions for tool selection and parameter extraction
- Return structured JSON responses with consistent `{ data, metadata }` shape — enables predictable frontend consumption
- Handle HTTP errors with typed error responses including `code` and `message` — never throw unstructured exceptions

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const server = new McpServer({ name: "skynav-mcp", version: "1.0.0" });

server.tool(
  "get-weather",
  {
    latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
    longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
  },
  async ({ latitude, longitude }) => {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`
    );
    const weather = await response.json();
    return {
      content: [{ type: "text", text: JSON.stringify(weather.current_weather) }],
    };
  }
);
```

## Geospatial Tool Patterns

- OpenMeteo weather: query `current_weather` and `hourly` endpoints with lat/lon — return temperature, wind speed, wind direction, and precipitation
- NOAA wind profiles: fetch GFS model data at altitude levels (925, 850, 700, 500 hPa) — critical for flight planning at different altitudes
- NOTAM aviation zones: query FAA NOTAM API with geographic bounding box — filter active NOTAMs by effective dates and affected altitudes
- Nominatim geocoding: forward and reverse geocode with `format=jsonv2` — include `User-Agent` header per Nominatim usage policy
- Elevation API: Open-Elevation or MapTiler for terrain height at coordinates — needed for ground clearance calculations
- Sunrise-sunset: query `sunrise-sunset.org/api` for dawn/dusk times — flight operations depend on daylight windows
- Air quality: OpenMeteo Air Quality API for PM2.5, PM10, and AQI — relevant for visibility and passenger comfort
- OSM POI search: Overpass API for nearby landing sites, hospitals, and landmarks — filtered by amenity and leisure tags

## KQL Query Patterns

- Use `summarize` with `bin(timestamp, 5m)` for time-window aggregations on balloon_telemetry — 5-minute bins balance granularity and performance
- Apply `series_decompose_anomalies()` on altitude and temperature series — detects sudden drops or spikes indicating equipment issues
- Join `balloon_telemetry` with `weather_observations` on `bin(timestamp, 10m)` and geographic proximity — correlates flight data with weather conditions
- Write `flight_alerts` queries with `where severity >= "warning"` and time-range filters — powers the dashboard alert panel

```kql
// Altitude anomaly detection for a specific balloon
balloon_telemetry
| where balloon_id == "B-001"
| where timestamp between (ago(1h) .. now())
| make-series altitude = avg(altitude_m) on timestamp step 1m
| extend anomalies = series_decompose_anomalies(altitude)
| mv-expand timestamp to typeof(datetime), altitude to typeof(real), anomalies to typeof(int)
| where anomalies != 0
```

## Fabric IQ Ontology

- Define each entity in a separate YAML file under `ontology/entities/` — one file per entity (Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow)
- Include `properties` (typed fields), `relationships` (foreign keys and N:N), and `measures` (computed aggregations) sections
- Use `relation_type: many_to_many` with explicit `junction_entity` for N:N relationships — Fabric IQ requires explicit junction tables
- Add `synonyms` arrays for natural language resolution — e.g., "aircraft" → Balloon, "no-fly zone" → RestrictedZone

```yaml
# ontology/entities/balloon.yaml
entity: Balloon
description: "A hot air balloon in the SkyNav fleet"
synonyms: ["aircraft", "ship", "vessel"]
properties:
  - name: balloon_id
    type: string
    primary_key: true
  - name: registration
    type: string
  - name: envelope_volume_m3
    type: float
  - name: max_payload_kg
    type: float
relationships:
  - target: Pilot
    relation_type: many_to_many
    junction_entity: PilotBalloonCertification
  - target: Flight
    relation_type: one_to_many
measures:
  - name: total_flight_hours
    expression: "sum(Flight.duration_hours)"
```

## Vitest and MSW Testing

- Mock all external HTTP APIs with MSW `http.get()` handlers — tests must never make real network calls
- Test each MCP tool in isolation with known input/output pairs — verify both success and error paths
- Validate Zod schemas reject invalid inputs with `expect(() => schema.parse(bad)).toThrow()` — ensures runtime safety
- Follow red-green-refactor: write the failing test, implement the tool, refactor for clarity

```typescript
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

const mockServer = setupServer(
  http.get("https://api.open-meteo.com/v1/forecast", () => {
    return HttpResponse.json({
      current_weather: { temperature: 22.5, windspeed: 12.3, winddirection: 180 },
    });
  })
);

beforeAll(() => mockServer.listen());
afterEach(() => mockServer.resetHandlers());
afterAll(() => mockServer.close());
```

## TypeScript Standards

- Enable `strict: true` and `noUncheckedIndexedAccess: true` in tsconfig — catches null access and type coercion bugs
- No `any` types — use `unknown` with type guards or Zod parsing for external data
- Prefer `interface` over `type` for object shapes — enables declaration merging and clearer error messages
- Use `as const` for string literal unions in tool names and entity types — prevents typos at compile time
