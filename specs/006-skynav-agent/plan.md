# 🎈 SkyNav Agent — Complete Development Plan

**Feature**: 006-skynav-agent
**Branch**: `006-SkyNav-Agent`
**Domain**: `skynav.fredgis.com`

## Problem & Objective

Build the **Microsoft Fabric "SkyNav Agent" workload** (feature 006) integrating:
1. An **interactive fleet map** displaying real-time balloon positions, trajectories, and statuses from KQL telemetry, with weather overlays (animated wind particles, precipitation radar, temperature heatmap, cloud cover)
2. A **conversational AI agent** (sidebar) to query the fleet, plan flights, and manage alerts — all tool calls via 4 MCP servers
3. An **ontology viewer** showing Fabric IQ entities (Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow) as an interactive force-directed graph, read dynamically via API
4. Everything packaged as a **Fabric workload** with the Extensibility Toolkit, deployed to `skynav.fredgis.com`

**Reference repositories:**
- `fredgis/SkyNav` — main project, master plan, specs, IoT simulator
- `fredgis/foot-agui-sample` — AG-UI + Copilot SDK + MCP pattern (agent architecture)
- `fredgis/FabricPRA` — Fabric workload pattern (Frontend/Backend/Manifest + NuGet + Azure deploy)

---

## Quality Gates (Cross-Cutting)

### Code Review on Every Task
Every completed task triggers a **mandatory code review** before integration:
- Automated: ESLint strict + TypeScript `strict: true` + `noUncheckedIndexedAccess` + zero `any`
- Automated: Vitest test suite must pass with **≥80% coverage** threshold
- Agent-assisted: `code-review` agent runs on every diff — only surfaces bugs, security issues, and logic errors (never style nits)
- No task is marked `done` until review passes

### Non-Regression Test Suite
A comprehensive regression test suite protects against breaking changes on every update:

| Layer | Framework | Strategy |
|-------|-----------|----------|
| **MCP Tools** | Vitest + MSW | Each tool tested in isolation with mocked HTTP. Input validation (Zod rejects bad input), success path, error path. Integration tests for multi-tool chains (Scenario 3 rerouting = 6 tools) |
| **React Components** | React Testing Library | Render + user interaction tests. Query by role/label/text (never CSS class). Snapshot tests for visual regression on BalloonMarker, FlightPlanCard, OntologyGraph |
| **AG-UI Bridge** | Vitest | Event translation correctness: Copilot SDK events → AG-UI SSE events. Mock Copilot SDK, assert event sequence |
| **Backend Routes** | Supertest + Vitest | HTTP endpoint tests: /api/copilotkit SSE, /api/webhook/activator payload, /health |
| **E2E Scenarios** | Playwright (stretch) | 4 demo scenarios as E2E: flight planning, monitoring, rerouting, historical analysis |

Tests run on **every code change** — CI gate blocks merge on failure.

### Custom Balloon Icons (Not Dots!)
Balloons are represented with **rich custom SVG icons** — never plain dots or default markers:

| Status | Icon | Visual |
|--------|------|--------|
| **Airborne** | Colorful hot-air balloon with basket, oriented by `heading_deg` | Vibrant multi-color envelope, visible basket, smooth CSS rotation, shadow on ground |
| **Grounded** | Deflated/parked balloon | Gray/muted tones, no basket shadow, smaller scale |
| **Alert** | Red warning balloon | Red-tinted envelope, CSS pulse animation, ⚠️ badge overlay, glow effect |
| **Descending** | Balloon with descent indicator | Orange tint, downward arrow overlay, altitude label |

- SVG inline via `L.divIcon` for crisp rendering at all zoom levels (no pixelation)
- 32×32px base, scales with map zoom (24px at low zoom, 48px at high zoom)
- Smooth CSS transitions for heading rotation and position updates
- Hover: scale up 1.2× + tooltip with balloon name + altitude

---

## All-MCP Architecture

All agent tool calls go through MCP servers — zero custom tools in Copilot SDK.
**KQL Eventhouse** and **Fabric IQ ontology** are external pre-existing resources provided by the Fabric workspace — this workload only reads from them via configuration parameters.

```
User ↔ CopilotKit Sidebar ↔ AG-UI (SSE) ↔ Copilot SDK
                                               │
                              ┌────────────────┼────────────────┐
                              ▼                ▼                ▼
                       skynav-data      skynav-ontology    skynav-wind
                         (MCP)             (MCP)             (MCP)
                           │                 │                 │
                     ┌─────┘           ┌─────┘                 │
                     ▼                 ▼                       ▼
              ┌────────────┐   ┌────────────────┐    Open-Meteo GFS/ICON
              │ Eventhouse │   │  Fabric IQ API │    (Pressure Levels)
              │   (KQL)    │   │  (REST + name) │
              └────────────┘   └────────────────┘
              PROVIDED          PROVIDED
              (cluster URL +    (API URL +
               database name)    ontology name)
                              │
                              ▼
                          open-meteo (MCP)
                              │
                              ▼
                     Open-Meteo API + RainViewer
```

### External Data Sources (Provided, Not Created)

| Resource | Connection Parameters | Environment Variables |
|----------|----------------------|----------------------|
| **KQL Eventhouse** | Cluster URL + Database name | `SKYNAV_EVENTHOUSE_CLUSTER_URL`, `SKYNAV_EVENTHOUSE_DATABASE` |
| **Fabric IQ Ontology** | API endpoint + Ontology name | `SKYNAV_ONTOLOGY_API_URL`, `SKYNAV_ONTOLOGY_NAME` |

Both are deployed independently in the Fabric workspace. This workload connects to them as read-only consumers.

### 4 MCP Servers

| Server | Tools | Data Source | Config Params |
|--------|-------|-------------|---------------|
| **skynav-data-mcp** | `get_fleet_status`, `get_balloon_detail`, `get_flight_history`, `get_active_alerts`, `recommend_landing_site`, `plan_flight`, `get_notams` | KQL Eventhouse (provided) + SIA/ICAO NOTAM API | `SKYNAV_EVENTHOUSE_CLUSTER_URL`, `SKYNAV_EVENTHOUSE_DATABASE` |
| **skynav-ontology-mcp** | `get_entities`, `get_entity_detail`, `get_relationships`, `search_ontology`, `check_restricted_zones` | Fabric IQ REST API (provided) | `SKYNAV_ONTOLOGY_API_URL`, `SKYNAV_ONTOLOGY_NAME` |
| **skynav-wind-mcp** | `get_wind_grid`, `get_wind_at_altitude`, `get_wind_forecast` | Open-Meteo pressure-level API (GFS/ICON) | None (public API) |
| **open-meteo** | `get_weather`, `get_forecast`, `get_air_quality`, `geocode_location`, `get_sunrise_sunset` | Open-Meteo API + RainViewer + Nominatim + sunrise-sunset.org | None (public APIs) |

**Total: 4 servers, 20 tools** (up from 17 — added `geocode_location`, `get_sunrise_sunset`, `get_notams` per demo scenario requirements)

---

## Demo Scenarios Coverage

The SkyNav master plan defines 4 demo scenarios. All 4 are now fully covered by this plan's MCP tools, UI components, and backend routes.

### Scenario 1: Flight Planning
> User: *"I want to organize a flight for 6 passengers tomorrow morning departing from Chenonceau. Is it possible?"*

| Required Capability | Coverage |
|---------------------|----------|
| Convert "Chenonceau" → GPS | `geocode_location` (open-meteo MCP) ✅ |
| 7-day weather forecast | `get_forecast` (open-meteo MCP) ✅ |
| Wind profile by altitude | `get_wind_at_altitude` (skynav-wind-mcp) ✅ |
| Dawn/dusk flight window | `get_sunrise_sunset` (open-meteo MCP) ✅ |
| Available balloons (capacity ≥ 6) | `get_entities` + `search_ontology` (skynav-ontology-mcp) ✅ |
| Certified pilots | `search_ontology` (skynav-ontology-mcp) ✅ |
| Active NOTAMs on route | `get_notams` (skynav-data-mcp) ✅ |
| Composite flight plan + score | `plan_flight` (skynav-data-mcp) ✅ |
| Map centers on Chenonceau | `state-sync` todo ✅ |
| Flight plan card in chat | `generative-ui` todo ✅ |
| Wind particles on map | `wind-layer` todo ✅ |

### Scenario 2: Real-Time Monitoring
> User: *"Where are our balloons in flight?"*

| Required Capability | Coverage |
|---------------------|----------|
| All balloon positions + states | `get_fleet_status` (skynav-data-mcp) ✅ |
| Full 14-field telemetry | `get_balloon_detail` (skynav-data-mcp) ✅ |
| Balloon names from ontology | `get_entities` (skynav-ontology-mcp) ✅ |
| Active Activator alerts | `get_active_alerts` (skynav-data-mcp) ✅ |
| Animated heading-oriented markers | `animated-markers` + `balloon-markers` todos ✅ |
| Color-coded by flight phase | `balloon-markers` todo ✅ |
| Sparkline altitude/speed/propane | `sparkline-charts` todo ✅ |
| Alert badges on map | `alert-overlay` todo ✅ |
| Status bar (3 in flight, 1 alert) | `status-bar` todo ✅ |

### Scenario 3: Activator-Triggered Rerouting (Multi-Tool)
> Activator triggers: *"Wind > 25 km/h on BALLOON-003"*

| Required Capability | Coverage |
|---------------------|----------|
| Receive Activator webhook | `activator-webhook` todo ✅ |
| Current balloon telemetry | `get_balloon_detail` (skynav-data-mcp) ✅ |
| Wind profile at lower altitudes | `get_wind_at_altitude` (skynav-wind-mcp) ✅ |
| Recommend landing sites | `recommend_landing_site` (skynav-data-mcp) ✅ |
| Check route clearance | `check_restricted_zones` (skynav-ontology-mcp) ✅ |
| Projected descent path on map | `projected-path` todo ✅ |
| Landing site markers (PRIMARY/SECONDARY) | `landing-site-markers` todo ✅ |
| CRITICAL alert card in chat | `generative-ui` todo ✅ |
| "Accept Recommendation" action button | `generative-ui` todo ✅ |
| Balloon marker flashes red | `animated-markers` todo ✅ |

### Scenario 4: Historical Analysis
> User: *"What are our best flight time slots this week based on history and forecasted weather?"*

| Required Capability | Coverage |
|---------------------|----------|
| Past 7 days flight data | `get_flight_history` (skynav-data-mcp) ✅ |
| 7-day weather forecast | `get_forecast` (open-meteo MCP) ✅ |
| Available pilots + balloons | `search_ontology` (skynav-ontology-mcp) ✅ |
| Dawn/dusk windows per day | `get_sunrise_sunset` (open-meteo MCP) ✅ |
| Flyability scoring table in chat | `generative-ui` todo ✅ |
| "Schedule Flight" action buttons | `generative-ui` todo ✅ |
| Follow-up suggestions | `chat-suggestions` todo ✅ |

---

## Project Structure

```
006-skynav-agent/
├── src/
│   ├── mcp-servers/                    ← 3 custom MCP servers (TypeScript)
│   │   ├── skynav-data/                ← Fleet data from KQL Eventhouse
│   │   │   ├── index.ts                   Server entry point
│   │   │   ├── tools/
│   │   │   │   ├── get-fleet-status.ts
│   │   │   │   ├── get-balloon-detail.ts
│   │   │   │   ├── get-flight-history.ts
│   │   │   │   ├── get-active-alerts.ts
│   │   │   │   ├── recommend-landing-site.ts
│   │   │   │   └── plan-flight.ts
│   │   │   └── kql-executor.ts            KQL query client (Azure Data Explorer SDK)
│   │   │
│   │   ├── skynav-ontology/            ← Fabric IQ ontology
│   │   │   ├── index.ts
│   │   │   └── tools/
│   │   │       ├── get-entities.ts
│   │   │       ├── get-entity-detail.ts
│   │   │       ├── get-relationships.ts
│   │   │       ├── search-ontology.ts
│   │   │       └── check-restricted-zones.ts
│   │   │
│   │   └── skynav-wind/                ← Wind & atmospheric data
│   │       ├── index.ts
│   │       └── tools/
│   │           ├── get-wind-grid.ts       Gridded u/v vectors for map particles
│   │           ├── get-wind-at-altitude.ts  Wind profile by altitude level
│   │           └── get-wind-forecast.ts   24h wind evolution
│   │
│   ├── Workload/
│   │   ├── Frontend/                   ← Vite + React 18 + Fluent UI + Leaflet + CopilotKit
│   │   │   ├── src/
│   │   │   │   ├── index.ui.tsx           Fabric iframe entry point
│   │   │   │   ├── index.worker.ts        Fabric SDK worker
│   │   │   │   ├── App.tsx                Main layout (map + sidebar + ontology tab)
│   │   │   │   ├── components/
│   │   │   │   │   ├── FleetMap.tsx           Interactive Leaflet map
│   │   │   │   │   ├── BalloonMarker.tsx      Animated balloon marker
│   │   │   │   │   ├── BalloonDetail.tsx      Balloon detail panel (4 tabs)
│   │   │   │   │   ├── FlightPath.tsx         Trajectory polyline
│   │   │   │   │   ├── AlertPanel.tsx         Active alerts panel
│   │   │   │   │   ├── StatusBar.tsx          Global status bar
│   │   │   │   │   ├── AgentSidebar.tsx       CopilotSidebar + generative UI
│   │   │   │   │   ├── WeatherOverlays.tsx    Wind particles, radar, heatmap, clouds
│   │   │   │   │   ├── WeatherToolbar.tsx     Weather layer toggles
│   │   │   │   │   ├── WeatherLegend.tsx      Dynamic legend
│   │   │   │   │   ├── OntologyViewer.tsx     Force-directed entity graph
│   │   │   │   │   └── OntologyDetail.tsx     Entity detail panel
│   │   │   │   ├── lib/
│   │   │   │   │   ├── types.ts               Shared TypeScript types
│   │   │   │   │   ├── kql-client.ts          KQL client for Eventhouse
│   │   │   │   │   └── copilot-sdk-agent.ts   AG-UI ↔ Copilot SDK bridge
│   │   │   │   ├── hooks/
│   │   │   │   │   ├── useTelemetry.ts        Real-time KQL polling hook
│   │   │   │   │   ├── useFleetState.ts       useCoAgent bidirectional state
│   │   │   │   │   └── useFabricContext.ts    Fabric workspace context
│   │   │   │   ├── services/
│   │   │   │   │   └── fabric-api.ts          Fabric API service
│   │   │   │   └── context/
│   │   │   │       └── WorkloadContext.tsx     Fabric context provider
│   │   │   ├── package.json
│   │   │   └── vite.config.ts
│   │   │
│   │   ├── Backend/                    ← Node.js Express + AG-UI endpoint
│   │   │   ├── src/
│   │   │   │   ├── index.ts               Express server
│   │   │   │   ├── routes/
│   │   │   │   │   ├── copilotkit.ts      POST /api/copilotkit (AG-UI SSE)
│   │   │   │   │   ├── telemetry.ts       GET /api/telemetry (KQL proxy)
│   │   │   │   │   └── health.ts          GET /health
│   │   │   │   ├── middleware/
│   │   │   │   │   └── fabric-auth.ts     Fabric token validation
│   │   │   │   └── types/
│   │   │   │       └── index.ts
│   │   │   ├── package.json
│   │   │   └── tsconfig.json
│   │   │
│   │   └── Manifest/                   ← Fabric Extensibility Toolkit
│   │       ├── WorkloadManifest.xml       Workload: Org.SkyNavAgent, endpoint: skynav.fredgis.com
│   │       ├── Product.json               Product metadata
│   │       ├── items/
│   │       │   └── SkyNavDashboard/
│   │       │       ├── SkyNavDashboardItem.json
│   │       │       └── SkyNavDashboardItem.xml
│   │       └── assets/
│   │           └── icon.png
│   │
│   └── mcp.json                        ← MCP servers configuration (4 servers)
│
├── specs/
│   └── 006-skynav-agent/
│       ├── spec.md                        Functional specification
│       ├── plan.md                        This development plan
│       ├── tasks.md                       Squad tasks
│       └── contracts/
│           ├── skynav-data-mcp.contract.md
│           ├── skynav-ontology-mcp.contract.md
│           ├── skynav-wind-mcp.contract.md
│           ├── agent-state.contract.md
│           └── backend-api.contract.md
│
├── docs/
│   ├── architecture.md                    Architecture overview + diagrams
│   ├── deployment.md                      Azure + Fabric deployment guide
│   └── mcp-servers.md                     MCP servers documentation
│
├── build/
│   └── scripts/
│       ├── build-nuget.ps1                NuGet packaging script
│       └── deploy.ps1                     Azure deployment script
│
├── AGENTS.md                              SkyNav agent persona instructions
└── .env.example                           Environment variables template
```

---

## Data Sources

### Primary: KQL Eventhouse (`balloon_telemetry`) — PROVIDED

> ⚠️ The Eventhouse is a **pre-existing resource** deployed in the Fabric workspace.
> This workload connects to it as a **read-only consumer** via two environment variables:
> - `SKYNAV_EVENTHOUSE_CLUSTER_URL` — Cluster endpoint (e.g., `https://skynav-eh.westeurope.kusto.data.microsoft.com`)
> - `SKYNAV_EVENTHOUSE_DATABASE` — Database name (e.g., `skynav_telemetry`)

14 fields per record, emitted every 5s per balloon:

| Field | Type | Description |
|-------|------|-------------|
| `balloon_id` | string | Unique fleet identifier (e.g., "B-001") |
| `timestamp` | datetime | UTC capture time ISO 8601 |
| `latitude` | float | GPS latitude in decimal degrees |
| `longitude` | float | GPS longitude in decimal degrees |
| `altitude_m` | float | Altitude in meters above sea level |
| `heading_deg` | float | Compass heading in degrees |
| `speed_kmh` | float | Ground speed in km/h |
| `wind_speed_kmh` | float | Wind speed at current altitude |
| `wind_direction_deg` | float | Wind direction at current altitude |
| `temperature_c` | float | Ambient temperature in Celsius |
| `propane_level_pct` | float | Remaining propane as percentage |
| `passenger_count` | int | Current passenger count |
| `flight_phase` | enum | preflight/ascending/cruising/descending/landed |
| `pilot_name` | string | Assigned pilot display name |

**Bounding box**: Loire Valley (lat 47.0–47.5, lon 0.5–1.5)

### Fabric IQ Ontology (6 entities, dynamic API access) — PROVIDED

> ⚠️ The ontology is a **pre-existing resource** deployed in the Fabric workspace.
> This workload reads it dynamically via two environment variables:
> - `SKYNAV_ONTOLOGY_API_URL` — Fabric IQ REST API endpoint
> - `SKYNAV_ONTOLOGY_NAME` — Ontology name (e.g., `SkyNav_Fleet_Ontology`)

| Entity | Key Properties | Relationships |
|--------|---------------|---------------|
| **Balloon** | id, name, model, envelope_volume_m3, max_passengers, status | → Flight (1:N), ↔ Pilot (N:N) |
| **Pilot** | id, name, license_number, certifications, total_flight_hours, status | ↔ Balloon (N:N), → Flight (1:N) |
| **Flight** | id, planned_date, passenger_count, status, route_geojson | → Balloon, → Pilot, → Site, → WeatherWindow |
| **Site** | id, name, type (launch/landing/both), lat/lon, max_balloons | ↔ RestrictedZone (N:N) |
| **RestrictedZone** | id, name, zone_type (CTR/TMA/prohibited), geometry_geojson, floor/ceiling | ↔ Site (N:N) |
| **WeatherWindow** | id, date, window_start/end, wind_speed, cloud_cover_pct, flyability_score | → Flight (conditions) |

### Wind Data (via skynav-wind-mcp)

| Tool | Input | Output | Used By |
|------|-------|--------|---------|
| `get_wind_grid` | bbox, altitude_m, resolution (0.25°) | 2D array of {lat, lon, u, v, speed_kmh, direction_deg} | Wind particle animation layer |
| `get_wind_at_altitude` | latitude, longitude | Array of {altitude_m, speed_kmh, direction_deg, gust_kmh} at 200/500/800/1200m | Flight planning, balloon detail |
| `get_wind_forecast` | latitude, longitude, altitude_m | 24h time series of {timestamp, speed_kmh, direction_deg} | Flight planning, weather panel |

### External Sources (via open-meteo MCP)
- **Open-Meteo**: temperature, precipitation, cloud cover, air quality
- **RainViewer**: animated precipitation radar tiles
- **NOTAM/SIA**: restricted airspace zones (via ontology MCP)

---

## MCP Tool Inventory (All 4 Servers)

| MCP Server | Tool | Type | Description |
|------------|------|------|-------------|
| **skynav-data** | `get_fleet_status` | STATE_DELTA | All current balloon positions → update map |
| **skynav-data** | `get_balloon_detail` | Generative UI | Full balloon details → info card in chat |
| **skynav-data** | `get_flight_history` | STATE_DELTA | Flight trajectory → draw trace on map |
| **skynav-data** | `get_active_alerts` | Generative UI | Active Activator alerts → alert card in chat |
| **skynav-data** | `recommend_landing_site` | Generative UI | Optimal landing site recommendation |
| **skynav-data** | `plan_flight` | Generative UI | Flight planning (KQL + ontology + wind + weather) |
| **skynav-ontology** | `get_entities` | JSON | List all ontology entities with properties |
| **skynav-ontology** | `get_entity_detail` | JSON | Entity detail (properties, relations, measures) |
| **skynav-ontology** | `get_relationships` | JSON | Entity relationship graph |
| **skynav-ontology** | `search_ontology` | JSON | Search entities by name/property |
| **skynav-ontology** | `check_restricted_zones` | JSON | Route vs restricted zones intersection |
| **skynav-wind** | `get_wind_grid` | JSON | Gridded wind vectors for map particle animation |
| **skynav-wind** | `get_wind_at_altitude` | JSON | Wind profile across altitude levels |
| **skynav-wind** | `get_wind_forecast` | JSON | 24h wind evolution at a point |
| **open-meteo** | `get_weather` | JSON | Current weather at GPS position |
| **open-meteo** | `get_forecast` | JSON | Multi-day forecast |
| **open-meteo** | `get_air_quality` | JSON | PM2.5, PM10, AQI |
| **open-meteo** | `geocode_location` | JSON | Forward/reverse geocoding via Nominatim (place name → GPS) |
| **open-meteo** | `get_sunrise_sunset` | JSON | Dawn/dusk/golden-hour times for a GPS position + date |
| **skynav-data** | `get_notams` | JSON | Active NOTAMs for bbox + altitude range (SIA/ICAO API) |

---

## Agent Integration Pattern (from foot-agui-sample)

### The 4 Layers

| Layer | Technology | Role in SkyNav |
|-------|-----------|----------------|
| **Fabric Frontend** | React 18 + Vite + Fluent UI + CopilotKit | Map + agent sidebar + ontology viewer in Fabric iframe |
| **AG-UI Protocol** | SSE (Server-Sent Events) | Streaming agent ↔ frontend communication |
| **GitHub Copilot SDK** | `@github/copilot-sdk` Node.js runtime | AI agent runtime, zero API key, dispatches to 4 MCP servers |
| **MCP Servers** | Model Context Protocol (4 servers) | ALL tool calls: fleet data, ontology, wind, weather |

### AG-UI ↔ Copilot SDK Bridge

Same pattern as `foot-agui-sample/src/lib/copilot-sdk-agent.ts`:
- `CopilotSDKAgent` extends `AbstractAgent` from `@ag-ui/client`
- Translates Copilot SDK events → AG-UI events
- All tools served by 4 MCP servers (zero custom tools in SDK)
- `useCoAgent<SkyNavAgentState>` for bidirectional map ↔ agent state

---

## Fabric Workload Pattern (from FabricPRA)

### Azure Infrastructure

| Resource | Purpose |
|----------|---------|
| **Azure Static Web App** | Hosts Frontend at `skynav.fredgis.com` (iframe inside Fabric) |
| **Azure App Service** | Hosts Backend (Express + AG-UI + 3 MCP servers) |
| **CosmosDB** (optional) | Workload config / agent session storage |
| **Entra ID App Registration** | AAD auth for the workload |

### Fabric Manifest

- `WorkloadManifest.xml`: declares `Org.SkyNavAgent`, type `FERemote`, AAD app, endpoint `https://skynav.fredgis.com`
- `Product.json`: metadata (name "SkyNav Fleet Manager", category "IoT & Analytics")
- `items/SkyNavDashboard/`: Fabric item type definition

### Packaging & Deployment

1. `npm run build` (Frontend Vite → dist/)
2. `npm run build` (Backend TypeScript → dist/)
3. `nuget pack` (Manifest + Frontend dist → .nupkg)
4. Upload NuGet → Fabric Admin Portal
5. Deploy Backend → Azure App Service
6. Deploy Frontend → Azure Static Web App (`skynav.fredgis.com`)

---

## Development Todos (70 total)

### Phase 0 — Scaffolding & Configuration (5)

| ID | Title | Description |
|----|-------|-------------|
| `scaffold-workload` | Scaffold workload structure | Create full tree (src/mcp-servers, src/Workload/Frontend+Backend+Manifest, specs, docs, build) matching FabricPRA pattern |
| `manifest-config` | Configure Fabric Manifest | WorkloadManifest.xml with `Org.SkyNavAgent`, endpoint `skynav.fredgis.com`, Product.json, SkyNavDashboard item |
| `frontend-init` | Initialize Frontend | Vite + React 18 + TypeScript + Fluent UI + `@ms-fabric/workload-client` + Leaflet + CopilotKit |
| `backend-init` | Initialize Backend | Express + TypeScript + placeholder routes (health, copilotkit, telemetry) |
| `types-shared` | Define shared types | TypeScript interfaces aligned with telemetry-payload.md contract (14 fields) + OntologyEntity + AgentState |

### Phase 1a — Interactive Map & Rich UI (18)

| ID | Title | Description |
|----|-------|-------------|
| `map-component` | Leaflet/MapLibre map | FleetMap.tsx with OSM basemap centered on Loire Valley, adaptive zoom |
| `balloon-markers` | Balloon markers | BalloonMarker.tsx: custom SVG hot-air balloon icons (see Quality Gates section). 4 states: airborne (colorful, heading-rotated), grounded (gray), alert (red pulse + ⚠️), descending (orange + ↓). L.divIcon with inline SVG, zoom-adaptive sizing |
| `balloon-icons-svg` | Custom SVG balloon icons | Design 3 SVG balloon icon variants as React components. Crisp at all zoom levels, CSS transitions for rotation + scale. Hover: 1.2× scale + tooltip. Export as BalloonIcon.tsx |
| `animated-markers` | Animated markers | CSS keyframes for heading rotation, alert pulse glow, smooth lat/lon interpolation (requestAnimationFrame), shadow trail on ground |
| `balloon-detail` | Balloon detail panel | BalloonDetail.tsx: click marker → slide-in panel with all 14 fields |
| `detail-tabs` | 4-tab detail panel | Tabs: Info (14 fields), History (altitude sparkline), Alerts (timeline), Weather (widget) |
| `flight-path` | Trajectory trace | FlightPath.tsx: polyline colored by altitude, animated trail |
| `projected-path` | Projected flight path | FlightProjection.tsx: dashed polyline for predicted future trajectory (wind + descent rate). Used in Scenario 3 rerouting |
| `landing-site-markers` | Landing site markers | LandingSiteMarker.tsx: ontology Site entities as green markers. PRIMARY/SECONDARY ranking from recommend_landing_site |
| `alert-overlay` | Alert overlay | Alert zones (strong wind, restricted zone) as translucent polygons |
| `toolbar-map` | Map toolbar | Flight phase filter chips, toggle alerts/zones, balloon search by name/ID, center fleet |
| `hover-popups` | Rich hover popups | Fluent UI popup with mini-sparklines, phase badge, propane gauge, wind indicator |
| `sparkline-charts` | Real-time sparklines | Mini-charts for altitude, propane, speed (recharts/visx). KQL 5-min rolling window |
| `status-bar` | Global status bar | Balloon counters, last update, KQL connection indicator, animated badges |
| `kql-client` | KQL client | kql-client.ts: connects to **provided** Eventhouse via `SKYNAV_EVENTHOUSE_CLUSTER_URL` + `SKYNAV_EVENTHOUSE_DATABASE`. Azure Data Explorer SDK. Read-only queries |
| `realtime-hook` | Real-time hook | useTelemetry.ts: KQL polling every 5s or SSE for continuous updates |
| `theme-fabric` | Fluent UI theme | Dark/light sync with Fabric, color tokens for phases (green/orange/red) |
| `resizable-layout` | Resizable layout | Split map 70% + sidebar 30% with drag handle, fullscreen collapse, tablet responsive |

### Phase 1b — Real-Time Weather Layers (6)

| ID | Title | Description |
|----|-------|-------------|
| `weather-toolbar` | Weather toolbar | Toggle group: 🌧️ Radar, 💨 Wind, 🌡️ Temp, ☁️ Clouds. Fluent UI icons active/inactive |
| `weather-radar-overlay` | Precipitation radar | RainViewer tile layer (animated). Toggle, adjustable opacity, 1h loop |
| `wind-layer` | Animated wind particles | Windy.com-style: particles showing direction + force. Color by speed (green/yellow/red) |
| `temperature-heatmap` | Temperature heatmap | Blue cold → red hot overlay. Open-Meteo data interpolated over Loire Valley |
| `cloud-cover-overlay` | Cloud cover | Semi-transparent graduated gray layer. Critical for flight visibility |
| `weather-legend` | Dynamic legend | Contextual legend adapting to active layers: color scales for wind, temp, precipitation |

### Phase 1c — Ontology Viewer (6)

| ID | Title | Description |
|----|-------|-------------|
| `ontology-tab` | Ontology viewer tab | Top-level tab: Map View / Ontology View. Fluent UI Pivot. State persists |
| `ontology-graph` | Interactive entity graph | Force-directed graph (d3-force): 6 entities as nodes, relationship edges. Click, drag, zoom |
| `ontology-api` | Fabric IQ API client | Connects to **provided** Fabric IQ ontology via `SKYNAV_ONTOLOGY_API_URL` + `SKYNAV_ONTOLOGY_NAME`. Read-only. Cache entities with TTL |
| `ontology-entity-detail` | Entity detail panel | Click node → slide-in panel: properties table, relationships, measures. Fluent UI DetailsList |
| `ontology-relationship-viz` | Relationship visualization | Edges colored by type (1:N blue, N:N orange). Hover → tooltip with cardinality |
| `ontology-search` | Entity search & filter | Search bar filtering entities. Highlight matching nodes in graph |

### Phase 2 — AI Agent & MCP Servers (18)

| ID | Title | Description |
|----|-------|-------------|
| `agui-bridge` | AG-UI ↔ Copilot SDK bridge | copilot-sdk-agent.ts adapted from foot-agui-sample, dispatching to 4 MCP servers |
| `agent-tools` | skynav-data-mcp server | MCP server: get_fleet_status, get_balloon_detail, get_flight_history, get_active_alerts, recommend_landing_site, get_notams. KQL backed |
| `ontology-mcp` | skynav-ontology-mcp server | MCP server: get_entities, get_entity_detail, get_relationships, search_ontology, check_restricted_zones |
| `wind-mcp` | skynav-wind-mcp server | MCP server: get_wind_grid, get_wind_at_altitude, get_wind_forecast. Open-Meteo pressure-level API |
| `wind-grid-tool` | get_wind_grid tool | Gridded u/v wind vectors over bounding box for map particle animation |
| `wind-altitude-tool` | get_wind_at_altitude tool | Wind profile at 200/500/800/1200m for flight planning |
| `wind-forecast-tool` | get_wind_forecast tool | 24h wind evolution time series |
| `geocode-tool` | geocode_location tool | Forward/reverse geocoding via Nominatim. Scenario 1: "Chenonceau" → lat/lon. User-Agent header per policy |
| `sunrise-sunset-tool` | get_sunrise_sunset tool | Dawn/dusk/golden-hour from sunrise-sunset.org. Scenario 1 + 4: flight window calculation |
| `notam-tool` | get_notams tool | Active NOTAMs from SIA/ICAO API with bbox + altitude range. Different from ontology check_restricted_zones |
| `mcp-flight-planning` | plan_flight tool | Orchestrates KQL + ontology + wind + weather + NOTAM + geocoding for flight planning |
| `mcp-restricted-zones` | check_restricted_zones tool | Route GeoJSON vs RestrictedZone ontology entities + NOTAM |
| `agent-sidebar` | CopilotKit sidebar | AgentSidebar.tsx with generative actions (info cards in chat) |
| `chat-suggestions` | Follow-up suggestions | useCopilotChatSuggestions: contextual follow-ups after each scenario (fleet status → "Show weather for X") |
| `state-sync` | Agent ↔ map state sync | useCoAgent<SkyNavAgentState>: agent selects balloon → map zooms |
| `generative-ui` | Generative UI cards | useCopilotAction + render for BalloonInfoCard, FlightPlanCard, AlertCard, ScoringTable |
| `mcp-integration` | MCP config (4 servers) | mcp.json declaring all 4 servers. Copilot SDK session config |
| `agent-persona` | System prompt & persona | AGENTS.md: "SkyNav" — Loire Valley aerial expert |

### Phase 3 — Fabric Integration (6)

| ID | Title | Description |
|----|-------|-------------|
| `fabric-entrypoints` | Fabric entry points | index.ui.tsx + index.worker.ts (FabricPRA pattern) |
| `fabric-context` | Fabric context | WorkloadContext.tsx + useFabricContext.ts: workspace ID, item ID, auth token |
| `fabric-auth` | Auth middleware | fabric-auth.ts: Fabric token validation in backend |
| `api-routes` | Backend API routes | /api/copilotkit (AG-UI SSE), /api/telemetry (KQL proxy), /health |
| `activator-webhook` | Activator webhook handler | POST /api/webhook/activator: receives Fabric Activator alerts (balloon_id, rule_name, severity, payload). Dispatches to agent via SSE push. Powers Scenario 3 auto-rerouting |
| `kql-service` | KQL executor (inside MCP) | Azure Data Explorer SDK client. Reads from **provided** Eventhouse via `SKYNAV_EVENTHOUSE_CLUSTER_URL` + `SKYNAV_EVENTHOUSE_DATABASE`. Fabric Managed Identity auth |

### Phase 4 — Build, Package & Deploy (4)

| ID | Title | Description |
|----|-------|-------------|
| `build-scripts` | Build scripts | build-nuget.ps1 for NuGet packaging |
| `deploy-scripts` | Deploy scripts | deploy.ps1: Azure resources + deploy to `skynav.fredgis.com` |
| `azure-config` | Azure config | .env.example with all variables: AAD app, `SKYNAV_EVENTHOUSE_CLUSTER_URL`, `SKYNAV_EVENTHOUSE_DATABASE`, `SKYNAV_ONTOLOGY_API_URL`, `SKYNAV_ONTOLOGY_NAME`, `SKYNAV_WEBHOOK_SECRET`, domain `skynav.fredgis.com` |
| `nuget-package` | NuGet package | .nupkg assembly for Fabric Admin Portal upload |

### Phase 5 — Specs & Documentation (6)

| ID | Title | Description |
|----|-------|-------------|
| `spec-006` | Full spec.md | Functional specification with scenarios and acceptance criteria |
| `tasks-006` | tasks.md | Detailed Squad Agent tasks |
| `contracts-tools` | MCP contracts | JSON Schema for all 4 MCP servers' tools + request/response examples |
| `contracts-state` | Agent state contract | SkyNavAgentState interface (selectedBalloon, fleetData, alerts, ontology) |
| `agents-md` | AGENTS.md | SkyNav agent persona instructions |
| `docs-architecture` | Architecture docs | docs/architecture.md + docs/deployment.md + docs/mcp-servers.md |

### Cross-Cutting — Quality Gates (3)

| ID | Title | Description |
|----|-------|-------------|
| `code-review-gate` | Code review gate | Every task: lint (ESLint strict) + type-check (tsc --noEmit) + test (Vitest ≥80% coverage) + code-review agent on diff. No task is `done` until gate passes |
| `regression-test-suite` | Non-regression test suite | Vitest + RTL + MSW regression tests for every component and MCP tool. Snapshot tests for UI, integration tests for multi-tool chains, E2E tests for 4 demo scenarios. CI blocks merge on failure |
| `balloon-icons-svg` | Custom SVG balloon icons | 4 icon variants (airborne/grounded/alert/descending) as inline SVG React components. L.divIcon, zoom-adaptive 24–48px, CSS transitions, hover tooltip. See Quality Gates section |

### Phase 6 — Code Review & Optimization (22 fixes) ✅ COMPLETED

3-agent adversarial code review (Advocate/Skeptic/Architect) found 3 Critical + 6 High + 8 Medium/Low issues. All 22 fixes applied:

| ID | Priority | Fix | Files |
|----|----------|-----|-------|
| `A1` | Critical | KQL auth: `withTokenCredential` replaces broken `withAadApplicationCredentialAuthentication` | `kql-executor.ts` |
| `A2` | Critical | Schema unification: single source of truth in `src/shared/types.ts` (14 fields) | `types.ts` + all consumers |
| `A3` | Critical | State bridge: `App.tsx` reads from `useFleetState()`, agent STATE_DELTA reaches the map | `App.tsx` |
| `B1` | High | KQL injection: `kql-sanitizer.ts` with regex validation + string escaping | `kql-sanitizer.ts`, `get-balloon-detail.ts`, `get-active-alerts.ts`, `get-flight-history.ts` |
| `B2` | High | CORS restricted: only `skynav.fredgis.com` + `*.fabric.microsoft.com` in prod | `index.ts` |
| `B3` | High | Auth on routes: `fabricAuthMiddleware` on copilotkit + telemetry endpoints | `index.ts` |
| `B4` | High | Webhook auth: HMAC secret validation via `webhookAuthMiddleware` | `webhook-auth.ts`, `index.ts` |
| `C1` | Medium | Move agent: `copilot-sdk-agent.ts` from Frontend to Backend (uses Node.js APIs) | `Backend/src/agents/` |
| `C2` | Medium | Fix paths: ESM `import.meta.url` for `__dirname` replacement | `copilot-sdk-agent.ts` |
| `C3` | Medium | Scoped dedup: `${threadId}:${message}` key prevents cross-user drops | `copilot-sdk-agent.ts` |
| `C4` | Medium | Shared initial state: `INITIAL_AGENT_STATE` constant replaces 3 inline copies | `types.ts` |
| `C5` | Medium | TTL cache utility: `src/shared/ttl-cache.ts` with maxSize (200) + half-eviction | `ttl-cache.ts` |
| `D1` | Medium | OntologyGraph perf: `useRef` + rAF batch (300 setState → ~10 re-renders) | `OntologyGraph.tsx` |
| `D2` | Low | WindLayer particles: `Float32Array` + efficient memory management | `WindLayer.tsx` |
| `D3` | Medium | Stale closure: `useFleetState` uses `useRef` + `useCallback` pattern | `useFleetState.ts` |
| `E2` | Low | Ontology tab: wired into `App.tsx` tab navigation | `App.tsx` |
| `E3` | Low | Webhook dispatch: `session-registry.ts` for broadcast to active SSE clients | `session-registry.ts` |
| `E4` | Low | Button handlers: GenerativeUI cards wired to `setSelectedBalloon`, `setShowFlightPlan` | `GenerativeUI.tsx` |
| `E5` | Low | FluentProvider: removed from child components (only in root) | `AgentSidebar.tsx` |
| `E6` | Low | Session destroy: wrapped in try-catch to handle race conditions | `copilot-sdk-agent.ts` |
| `E7` | Low | Backoff: reconnection with exponential backoff on WebSocket/SSE failures | `useTelemetry.ts` |

See `code-review.md` for full adversarial analysis and resolution details.

### Phase 7 — Production Hardening (4 fixes) ✅ COMPLETED

| ID | Fix | Files |
|----|-----|-------|
| `H1` | **jose JWKS validation** — Replace base64 JWT decode with `createRemoteJWKSet` + `jwtVerify` (RS256 signature, issuer, audience). No client secret needed. | `fabric-auth.ts`, `fabric-auth.test.ts` |
| `H2` | **Rate limiting** — `express-rate-limit` on `/api/copilotkit` (10/min) + `/api/webhook` (30/min) | `index.ts` |
| `H3` | **Deep health check** — `/health` checks KQL, Fabric IQ, MCP config, env vars. Returns structured JSON with per-component status. | `routes/health.ts`, `index.ts` |
| `H4` | **Auth on ontology** — Added `fabricAuthMiddleware` to `/api/ontology` (was unprotected) | `index.ts` |

### Phase 8 — Deep Review Fixes (12 fixes) ✅ COMPLETED

3-agent adversarial deep review (Advocate / Skeptic / Architect) found 12 issues. All fixed in single commit.

| ID | Priority | Fix | Files |
|----|----------|-----|-------|
| `DR1` | Critical | **NODE_ENV bypass** — Changed `!== "production"` to `=== "development"` | `fabric-auth.ts` |
| `DR2` | High | **Audience guard** — Added `SKYNAV_AAD_CLIENT_ID` null check before `jwtVerify` | `fabric-auth.ts`, `fabric-auth.test.ts` |
| `DR3` | Medium | **Double auth removed** — Removed duplicate `fabricAuthMiddleware` from ontology.ts | `ontology.ts` |
| `DR4` | Medium | **Trust proxy** — Added `app.set("trust proxy", 1)` for Azure App Service | `index.ts` |
| `DR5` | Medium | **Timing-safe** — Replaced `!==` with `crypto.timingSafeEqual` | `webhook-auth.ts` |
| `DR6` | Medium | **Env consolidation** — Exported `REQUIRED_ENV_KEYS` from `types/index.ts` | `types/index.ts`, `health.ts` |
| `DR7` | Medium | **Health tests** — 913-line test suite for health check route | `health.test.ts` |
| `DR8` | Medium | **Webhook validation** — Added Zod schema for Activator payload | `webhook.ts` |
| `DR9` | Low | **Error sanitization** — Never forward raw Fabric IQ error bodies | `ontology.ts` |
| `DR10` | Low | **Health leaks** — Sanitize paths/env names in production | `health.ts` |
| `DR11` | Low | **Version** — Read from `package.json` instead of hardcoded `"0.1.0"` | `health.ts` |
| `DR12` | Low | **JWKS doc** — Process restart needed after tenant change | `fabric-auth.ts` |

---

## Phase Dependencies

```
Phase 0 (Scaffolding) ──▶ Phase 1a (Map & UI)    ──┐
                       ──▶ Phase 1b (Weather)     ──┤
                       ──▶ Phase 1c (Ontology)    ──┤──▶ Phase 4 (Build & Deploy)
                       ──▶ Phase 2 (Agent & MCP)  ──┤
                       ──▶ Phase 3 (Fabric)       ──┘
Phase 5 (Specs & Docs) runs in parallel throughout
Phase 6 (Optimization) runs after adversarial code review ✅ DONE
Phase 7 (Hardening) runs after optimization ✅ DONE
Phase 8 (Deep Review) runs after hardening ✅ DONE
Quality Gates (review + tests + icons) run on EVERY task completion
```

- Phases 1a, 1b, 1c, 2, and 3 can run **in parallel** after Phase 0
- Phase 4 requires convergence of all previous phases
- Phase 5 runs continuously in parallel
- Phase 6 (22 optimization fixes) completed after 3-agent adversarial review
- Phase 8 (12 deep review fixes) completed after 3-agent adversarial deep review
- **Code review gate** runs after each task — blocks `done` status on failure
- **Regression tests** accumulate with each task — CI runs full suite on every change

---

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | Vite + React + TypeScript + Fluent UI | 5 + 18 + 5 + 9 |
| Map | Leaflet or MapLibre GL | 1.9+ / 4+ |
| Charts | Recharts or visx (sparklines) | latest |
| Graph | d3-force or react-force-graph (ontology) | latest |
| Chat UI | CopilotKit (Sidebar) | 1.50+ |
| Protocol | AG-UI (SSE events) | 0.0.46+ |
| Agent Runtime | GitHub Copilot SDK | 0.1.29+ |
| MCP | @modelcontextprotocol/sdk (4 servers) | latest |
| Backend | Express + TypeScript | 4.18 + 5.3 |
| Fabric SDK | @ms-fabric/workload-client | 3.0+ |
| KQL | Azure Data Explorer SDK | latest |
| Deploy | Azure Static Web App + App Service | — |
| Packaging | NuGet (Fabric Extensibility Toolkit) | — |

---

## Key Design Decisions

1. **All-MCP architecture**: Copilot SDK has zero custom tools — all calls dispatched to 4 MCP servers. Cleaner, testable, independently deployable.
2. **Dedicated wind MCP**: `skynav-wind-mcp` provides gridded wind data (u/v vectors) for map particle animation and altitude-level profiles for flight planning. Separate from open-meteo which handles temperature/precipitation/air quality.
3. **FabricPRA pattern**: Workload uses `FERemote` → Frontend at `skynav.fredgis.com`, displayed in Fabric via iframe.
4. **foot-agui-sample pattern**: `CopilotSDKAgent` bridge translates Copilot SDK events → AG-UI for CopilotKit React hooks. Lives in **Backend** (not Frontend) because it requires Node.js `fs`/`path` APIs.
5. **KQL as source of truth**: All real-time fleet data from Eventhouse `balloon_telemetry` via KQL queries inside skynav-data MCP.
6. **Frozen telemetry contract**: 14-field IoT payload is immutable — single source of truth in `src/shared/types.ts`.
7. **Dynamic ontology**: Ontology viewer reads Fabric IQ entities at runtime via API — no hardcoded entity definitions.
8. **Clean separation**: `/src/mcp-servers` for MCP logic, `/src/Workload` for Fabric workload (Frontend/Backend/Manifest), `/src/shared` for cross-cutting types and utilities, `/specs` for specifications.
9. **Shared utilities**: `src/shared/types.ts` (canonical BalloonTelemetry, AgentState, INITIAL_AGENT_STATE) + `src/shared/ttl-cache.ts` (bounded TTLCache with maxSize) — imported by Frontend, Backend, and MCP servers.
10. **Zero-secret auth**: JWT validated via JWKS public keys (jose library), KQL via Managed Identity (`DefaultAzureCredential`) — no `SKYNAV_AAD_CLIENT_SECRET` needed. Only secret is `SKYNAV_WEBHOOK_SECRET` for Fabric Activator HMAC.
11. **Defense in depth**: 6 security layers — jose JWKS validation, CORS restriction, KQL sanitizer, webhook HMAC, rate limiting (`express-rate-limit`), scoped dedup.
