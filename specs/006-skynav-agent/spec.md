# 🎈 Spec 006 — SkyNav Agent (Fabric Workload)

**Feature**: 006-skynav-agent  
**Branch**: `006-SkyNav-Agent`  
**Squad**: Squad Agent (Zephyr, Cumulus, Tornade, Mistral)  
**Domain**: `skynav.fredgis.com`  
**Status**: ✅ Implemented

---

## Table of Contents

1. [Problem Statement](#problem-statement)
2. [Solution Overview](#solution-overview)
3. [Architecture](#architecture)
4. [Demo Scenarios](#demo-scenarios)
5. [MCP Tools Reference](#mcp-tools-reference)
6. [UI Components Reference](#ui-components-reference)
7. [Data Sources](#data-sources)
8. [Acceptance Criteria](#acceptance-criteria)
9. [Non-Functional Requirements](#non-functional-requirements)

---

## Problem Statement

Hot air balloon fleet operators in the Loire Valley need to:

1. **Plan flights** based on real-time weather, wind profiles, pilot/balloon availability, and airspace restrictions
2. **Monitor active flights** with live telemetry (14 fields), GPS tracking, flight phase visualization, and alert management
3. **Respond to emergencies** when Fabric Activator detects critical conditions (high wind, low fuel, restricted zone entry)
4. **Analyze historical data** to identify optimal flight windows and maximize flyability

**Current limitations**:
- No unified dashboard combining telemetry (Eventhouse KQL), ontology (Fabric IQ), and weather (external APIs)
- No conversational AI to orchestrate multi-tool workflows (e.g., "Plan a flight for 6 passengers tomorrow from Chenonceau")
- No automated alert-driven rerouting (Activator webhook → agent → landing site recommendation)

**Solution**: A Microsoft Fabric workload with an interactive fleet map, conversational AI agent (Azure OpenAI with direct KQL tools + 3 MCP servers), and ontology viewer — all packaged and deployed via the Extensibility Toolkit.

---

## Solution Overview

SkyNav Agent is a Microsoft Fabric workload providing:

### 1. Interactive Fleet Map

- **Leaflet-based map** centered on Loire Valley (47.41°N, 0.98°E) with OpenStreetMap basemap
- **Custom balloon markers** (animated SVG icons) showing:
  - Airborne balloons: colorful hot-air balloon oriented by `heading_deg`, smooth rotation via CSS transforms
  - Grounded balloons: gray/muted tones, smaller scale
  - Alert balloons: red-tinted with CSS pulse animation and ⚠️ badge overlay
  - Descending balloons: orange with downward arrow indicator
- **Flight trajectories** as colored polylines (altitude-based gradient)
- **Weather overlays** (4 layers):
  - Animated wind particles (Windy.com-style, using `get_wind_grid`)
  - Precipitation radar (RainViewer API, 1-hour loop)
  - Temperature heatmap (Open-Meteo, blue → red gradient)
  - Cloud cover (semi-transparent gray overlay)
- **Real-time telemetry** polling Eventhouse KQL every 5 seconds via `useTelemetry` hook
- **Status bar** showing balloon counters (3 in flight, 1 alert), last update timestamp, KQL connection indicator

### 2. Conversational AI Agent

- **CopilotKit** chat panel with AG-UI Server-Sent Events (SSE) streaming
- **Azure OpenAI** (gpt-5.2) with 4 direct backend tools + 3 MCP servers (15 tools) for extended scenarios:
  - Backend tools: `get_fleet_status`, `get_balloon_detail`, `get_active_alerts`, `get_weather`
  - `skynav-data-mcp` (7 tools): fleet status, alerts, flight planning, landing sites, NOTAMs
  - `skynav-ontology-mcp` (5 tools): entities, relationships, search, restricted zone checks
  - `skynav-wind-mcp` (3 tools): wind grid, wind at altitude, wind forecast
- **Generative UI** with rich cards in chat:
  - `BalloonInfoCard`: 14 telemetry fields, altitude sparkline, phase badge
  - `FlightPlanCard`: flyability score (0-100), weather/wind summary, available balloons/pilots, "Schedule Flight" action button
  - `AlertCard`: severity badge, message, timestamp, "Acknowledge" button
  - `ScoringTable`: optimal flight windows table with dawn/dusk times, wind conditions, availability
- **Bidirectional state sync** (`useCoAgent<SkyNavAgentState>`):
  - User clicks balloon → UI sets `selectedBalloonId` → agent sees selection
  - Agent says "Show balloon B-001" → agent sets `selectedBalloonId` → map pans and zooms
- **Follow-up suggestions** after each scenario (e.g., after fleet status → "Show weather for B-001")

### 3. Ontology Viewer

- **Force-directed graph** (d3-force) visualizing 6 entity types:
  - Balloon (red nodes)
  - Pilot (blue nodes)
  - Flight (green nodes)
  - Site (orange nodes)
  - RestrictedZone (purple nodes)
  - WeatherWindow (cyan nodes)
- **Relationship edges** colored by type (one-to-many: blue, many-to-many: orange)
- **Entity detail panel** slides in on node click, showing properties table and relationships
- **Search & filter** highlighting matching nodes in the graph
- **API-driven**: reads from provided Fabric IQ ontology via `SKYNAV_ONTOLOGY_API_URL` + `SKYNAV_ONTOLOGY_NAME`

### 4. Fabric Workload Package

- **Extensibility Toolkit** manifest (`WorkloadManifest.xml`) with workload ID `Org.SkyNavAgent`
- **Frontend**: Vite + React 18 + Fluent UI + Leaflet + CopilotKit, bundled for Fabric iframe
- **Backend**: Node.js Express server with AG-UI SSE endpoint (`/api/copilotkit`), KQL proxy routes, Activator webhook receiver
- **Deployed** to `skynav.fredgis.com` with Azure App Service + Azure Static Web Apps
- **NuGet package** (`.nupkg`) for upload to Fabric Admin Portal

---

## Architecture

### All-MCP Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────┐
│ User (Browser)                                                            │
│   ↕                                                                       │
│ React UI (Vite + Fluent + Leaflet + CopilotKit)                         │
│   ├── FleetMap (Balloon markers, trajectories, weather overlays)        │
│   ├── AgentSidebar (CopilotKit chat + generative UI cards)              │
│   └── OntologyViewer (Force-directed graph)                             │
└──────────────────────────────────────────────────────────────────────────┘
         ↕ SSE (Server-Sent Events) + REST API
┌──────────────────────────────────────────────────────────────────────────┐
│ Backend (Node.js Express)                                                 │
│   ├── POST /api/copilotkit    → AG-UI SSE stream                        │
│   ├── GET  /api/telemetry/*   → KQL Eventhouse proxy (future)           │
│   ├── POST /api/webhook/activator → Fabric Activator receiver           │
│   └── GET  /api/ontology/*    → Fabric IQ API proxy (with auth)         │
└──────────────────────────────────────────────────────────────────────────┘
         ↕ AG-UI Protocol
┌──────────────────────────────────────────────────────────────────────────┐
│ Copilot SDK Agent (copilot-sdk-agent.ts)                                 │
│   ├── Event stream translator (Copilot SDK → AG-UI)                     │
│   ├── State manager (SkyNavAgentState bidirectional sync)               │
│   └── MCP session orchestrator                                           │
└──────────────────────────────────────────────────────────────────────────┘
         ↕ MCP Protocol
┌─────────────────────┬─────────────────────┬─────────────────────┬────────┐
│ skynav-data-mcp     │ skynav-ontology-mcp │ skynav-wind-mcp     │ open-  │
│ (7 tools)           │ (5 tools)           │ (3 tools)           │ meteo  │
│                     │                     │                     │ (5)    │
├─────────────────────┼─────────────────────┼─────────────────────┼────────┤
│ • get_fleet_status  │ • get_entities      │ • get_wind_grid     │ • get_ │
│ • get_balloon_      │ • get_entity_detail │ • get_wind_at_      │   weat │
│   detail            │ • get_relationships │   altitude          │   her  │
│ • get_flight_       │ • search_ontology   │ • get_wind_forecast │ • get_ │
│   history           │ • check_restricted_ │                     │   fore │
│ • get_active_alerts │   zones             │                     │   cast │
│ • recommend_landing │                     │                     │ • ...  │
│   _site             │                     │                     │        │
│ • plan_flight       │                     │                     │        │
│ • get_notams        │                     │                     │        │
└─────────────────────┴─────────────────────┴─────────────────────┴────────┘
         ↕                    ↕                    ↕                  ↕
┌─────────────────────┬─────────────────────┬─────────────────────┬────────┐
│ KQL Eventhouse      │ Fabric IQ API       │ Open-Meteo          │ Other  │
│ (PROVIDED)          │ (PROVIDED)          │ pressure-level API  │ APIs   │
│                     │                     │ (public)            │        │
│ Tables:             │ Ontology:           │                     │        │
│ • balloon_telemetry │ • Balloon           │ GFS/ICON model      │        │
│ • flight_alerts     │ • Pilot             │ wind at 1000/950/   │        │
│ • weather_obs       │ • Flight            │ 925/850/700 hPa     │        │
│                     │ • Site              │                     │        │
│                     │ • RestrictedZone    │                     │        │
│                     │ • WeatherWindow     │                     │        │
└─────────────────────┴─────────────────────┴─────────────────────┴────────┘
```

**Key design principles**:
1. **All tools via MCP** — zero custom tools in Copilot SDK, ensuring modularity and reusability
2. **Provided data sources** — Eventhouse and Fabric IQ ontology exist independently, workload connects read-only via configuration
3. **Bidirectional state** — agent and UI can both read/write `SkyNavAgentState` for seamless UX
4. **SSE streaming** — AG-UI events (text deltas, tool calls, state updates) stream from backend to frontend

---

## Demo Scenarios

### Scenario 1: Flight Planning

**User**: *"I want to organize a flight for 6 passengers tomorrow morning departing from Chenonceau. Is it possible?"*

**Agent workflow**:

1. **Geocode location** (`geocode_location` from open-meteo):
   - Input: `{ query: "Chenonceau, France" }`
   - Output: `{ lat: 47.3297, lon: 1.0708 }`

2. **Get weather forecast** (`get_forecast` from open-meteo):
   - Input: `{ latitude: 47.3297, longitude: 1.0708, days: 1 }`
   - Output: Temperature 22°C, clear skies, visibility 10km

3. **Get wind profile** (`get_wind_at_altitude` from skynav-wind-mcp):
   - Input: `{ latitude: 47.3297, longitude: 1.0708 }`
   - Output: 200m: 8 km/h NW, 500m: 12 km/h NW, 800m: 15 km/h NW

4. **Get sunrise/sunset** (`get_sunrise_sunset` from open-meteo):
   - Input: `{ latitude: 47.3297, longitude: 1.0708, date: "2024-06-20" }`
   - Output: Dawn: 05:57, Sunrise: 06:30, Golden hour ends: 07:15

5. **Find available balloons** (`search_ontology` from skynav-ontology-mcp):
   - Input: `{ query: "balloon capacity >= 6", entity_type: "Balloon" }`
   - Output: B-001 (max 8), B-003 (max 6)

6. **Find certified pilots** (`search_ontology` from skynav-ontology-mcp):
   - Input: `{ query: "certified pilots for B-001 or B-003" }`
   - Output: P-101 (Marie Dubois), P-102 (Jean Martin)

7. **Check NOTAMs** (`get_notams` from skynav-data-mcp):
   - Input: `{ bbox: { north: 47.4, south: 47.2, east: 1.2, west: 0.9 }, altitude_m: 500 }`
   - Output: 0 active NOTAMs

8. **Generate flight plan** (`plan_flight` from skynav-data-mcp):
   - Input: `{ departure_location: "Chenonceau", passenger_count: 6, preferred_date: "2024-06-20T06:30:00Z" }`
   - Output: Flyability score 86/100, recommendations: "Optimal launch 06:30-07:30, 60-90 min duration, 15km landing sites available"

**UI changes** (via `STATE_UPDATE` event):
- `mapCenter`: `{ lat: 47.3297, lng: 1.0708 }`
- `mapZoom`: 13
- `weatherLayers.wind`: true (agent enables wind overlay)

**Generative UI**:
Agent renders `FlightPlanCard` in chat with:
- Flyability score gauge (86/100, green)
- Weather summary: "Clear skies, 22°C, light winds 8-12 km/h from NW"
- Available: B-001, B-003 (with photos)
- Pilots: Marie Dubois, Jean Martin
- "Schedule Flight" button → opens booking form

**Expected result**: User sees the flight plan card, map pans to Chenonceau with wind overlay, and receives a clear "yes" with recommended launch window.

---

### Scenario 2: Real-Time Monitoring

**User**: *"Where are our balloons in flight?"*

**Agent workflow**:

1. **Get fleet status** (`get_fleet_status` from skynav-data-mcp):
   - Input: `{}` (no parameters)
   - Output: 4 balloons (B-001 cruising at 487m, B-002 landed, B-003 ascending at 312m, B-004 descending at 156m)

2. **Get active alerts** (`get_active_alerts` from skynav-data-mcp):
   - Input: `{}` (all balloons)
   - Output: 1 alert (B-003: "Wind speed approaching 25 km/h threshold")

**UI changes**:
- Status bar updates: "3 in flight, 1 alert"
- B-001 marker: Blue (cruising)
- B-002 marker: Gray (landed)
- B-003 marker: Green → pulsing red (ascending → alert)
- B-004 marker: Orange (descending)

**Generative UI**:
Agent renders 4 `BalloonInfoCard` instances in chat:
- B-001: Altitude 487m ↑, heading 225° (SW), propane 73%, phase: cruising
- B-002: On ground, last flight 2 hours ago
- B-003: Altitude 312m ↑, **ALERT** ⚠️ "High wind warning", propane 85%
- B-004: Altitude 156m ↓, heading 180° (S), propane 58%, descending

**Expected result**: User sees a real-time fleet summary in chat and on the map, with B-003 highlighted due to the wind alert.

---

### Scenario 3: Activator-Triggered Rerouting (Multi-Tool)

**Trigger**: Fabric Activator detects wind speed > 25 km/h on B-003, sends webhook to `/api/webhook/activator`:

```json
{
  "balloon_id": "B-003",
  "rule_name": "high_wind_alert",
  "severity": "critical",
  "payload": { "wind_speed_kmh": 27.3, "altitude_m": 650 }
}
```

**Backend action**: Webhook handler dispatches event to all connected AG-UI SSE sessions.

**Agent receives alert** and auto-executes (no user prompt needed):

1. **Get balloon detail** (`get_balloon_detail` from skynav-data-mcp):
   - Input: `{ balloon_id: "B-003" }`
   - Output: Current position (47.4235, 1.0123), altitude 650m, heading 230°, fuel 67%

2. **Get wind at lower altitudes** (`get_wind_at_altitude` from skynav-wind-mcp):
   - Input: `{ latitude: 47.4235, longitude: 1.0123 }`
   - Output: 200m: 18 km/h, 500m: 22 km/h, 800m: 28 km/h ← safer to descend

3. **Recommend landing sites** (`recommend_landing_site` from skynav-data-mcp):
   - Input: `{ latitude: 47.4235, longitude: 1.0123, altitude_m: 650, wind_speed_kmh: 27.3 }`
   - Output: S-001 (Meadowlands Park, 4.2 km, safety score 88, PRIMARY), S-003 (Valley Fields, 7.1 km, score 76, SECONDARY)

4. **Check route clearance** (`check_restricted_zones` from skynav-ontology-mcp):
   - Input: `{ route_geojson: { type: "LineString", coordinates: [[1.0123, 47.4235], [1.0234, 47.4150]] }, altitude_m: 300 }`
   - Output: `{ status: "CLEAR", violations: [] }`

**UI changes**:
- B-003 marker: Pulsing red + ⚠️ badge
- Projected descent path: Dashed orange polyline from current position to S-001
- S-001 marker: Green with "PRIMARY" label
- S-003 marker: Light green with "SECONDARY" label
- Map auto-pans to B-003 with zoom 14

**Generative UI**:
Agent renders critical `AlertCard` in chat:
- Title: "🚨 CRITICAL ALERT — Balloon B-003"
- Message: "Wind speed exceeded 25 km/h threshold (27.3 km/h at 650m). Immediate descent recommended."
- Actions:
  - "Recommend Landing Sites" button (pre-clicked, shows S-001 and S-003)
  - "Accept Primary Site" button → dispatches command to pilot

**Expected result**: Within seconds of the Activator webhook, the user sees the alert, recommended landing sites, and a projected descent path — all without manual prompting.

---

### Scenario 4: Historical Analysis

**User**: *"What are our best flight time slots this week based on history and forecasted weather?"*

**Agent workflow**:

1. **Get historical flight data** (`get_flight_history` for all balloons over 7 days):
   - Aggregates successful flights by time slot (06:00-08:00, 16:00-18:00)
   - Calculates avg duration, propane consumption, passenger satisfaction

2. **Get 7-day weather forecast** (`get_forecast` from open-meteo):
   - Input: `{ latitude: 47.41, longitude: 0.98, days: 7 }`
   - Output: Per-day temperature, precipitation, cloud cover

3. **Get 7-day wind forecast** (`get_wind_forecast` from skynav-wind-mcp):
   - Input: `{ latitude: 47.41, longitude: 0.98, altitude_m: 500 }`
   - Output: Per-day wind speed and direction

4. **Get sunrise/sunset for all 7 days** (`get_sunrise_sunset` from open-meteo):
   - Calculates dawn/dusk windows for each day

5. **Check pilot/balloon availability** (`search_ontology` from skynav-ontology-mcp):
   - Queries scheduled maintenance, pilot vacations

**Scoring algorithm**:
For each day + time slot:
- Weather score: 100 - (rain% × 0.5) - (cloud_cover% × 0.3)
- Wind score: 100 if < 15 km/h, 80 if 15-20, 60 if 20-25, 0 if > 25
- Availability score: 100 if 2+ balloons + 2+ pilots, 70 if 1 balloon + 1 pilot
- Flyability = (weather + wind + availability) / 3

**Generative UI**:
Agent renders `ScoringTable` in chat:

| Day | Time Slot | Flyability | Weather | Wind | Availability | Action |
|-----|-----------|------------|---------|------|--------------|--------|
| Wed Jun 19 | 06:30-08:00 | **94** ✅ | Clear (95) | 8 km/h NW (100) | 3 balloons, 4 pilots (90) | [Schedule] |
| Wed Jun 19 | 17:00-18:30 | **88** ✅ | Partly cloudy (85) | 12 km/h W (95) | 2 balloons, 3 pilots (85) | [Schedule] |
| Thu Jun 20 | 06:30-08:00 | **91** ✅ | Clear (92) | 10 km/h NW (98) | 3 balloons, 4 pilots (85) | [Schedule] |
| Fri Jun 21 | 06:30-08:00 | **68** ⚠️ | Cloudy (70) | 18 km/h SW (80) | 2 balloons, 2 pilots (55) | [View] |
| Sat Jun 22 | 06:30-08:00 | **42** ❌ | Rain (45) | 22 km/h S (60) | 1 balloon, 2 pilots (20) | [Skip] |

**Follow-up suggestions** (via `useCopilotChatSuggestions`):
- "Schedule flight for Wednesday 06:30"
- "Show weather details for Friday"
- "Check pilot availability for Thursday"

**Expected result**: User gets a data-driven recommendation table with optimal time slots highlighted, backed by historical trends and forecasts.

---

## MCP Tools Reference

### skynav-data-mcp (7 tools)

| Tool | Description | Input | Output |
|------|-------------|-------|--------|
| `get_fleet_status` | Latest telemetry for all balloons | None | `{ balloons: BalloonTelemetry[] }` |
| `get_balloon_detail` | Last 10 readings for a balloon | `balloon_id: string` | `{ readings: BalloonTelemetry[] }` |
| `get_flight_history` | GPS trajectory over time window | `balloon_id: string, hours: number` | `{ positions: Position[] }` |
| `get_active_alerts` | Active alerts (severity ≥ warning) | `balloon_id?: string` | `{ alerts: FlightAlert[] }` |
| `recommend_landing_site` | Safe landing sites near position | `lat, lon, altitude_m, wind_speed_kmh` | `{ sites: LandingSite[] }` |
| `plan_flight` | Full flight plan with flyability | `departure_location, passenger_count, preferred_date` | `{ plan: FlightPlan }` |
| `get_notams` | Active aviation NOTAMs | `bbox, altitude_m?` | `{ notams: Notam[] }` |

**Data source**: KQL Eventhouse (provided via `SKYNAV_EVENTHOUSE_CLUSTER_URL` + `SKYNAV_EVENTHOUSE_DATABASE`)

---

### skynav-ontology-mcp (5 tools)

| Tool | Description | Input | Output |
|------|-------------|-------|--------|
| `get_entities` | List entities by type | `entity_type?: string` | `{ entities: OntologyEntity[] }` |
| `get_entity_detail` | Full entity details | `entity_type, entity_id` | `{ entity: OntologyEntity }` |
| `get_relationships` | Query entity relationships | `source_type?, target_type?` | `{ relationships: OntologyRelationship[] }` |
| `search_ontology` | Full-text search entities | `query, entity_type?` | `{ results: OntologyEntity[] }` |
| `check_restricted_zones` | Route vs restricted zones | `route_geojson, altitude_m` | `{ status: "CLEAR"\|"VIOLATION", violations: RestrictedZone[] }` |

**Data source**: Fabric IQ API (provided via `SKYNAV_ONTOLOGY_API_URL` + `SKYNAV_ONTOLOGY_NAME`)

**Entity types**: Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow

---

### skynav-wind-mcp (3 tools)

| Tool | Description | Input | Output |
|------|-------------|-------|--------|
| `get_wind_grid` | Grid of wind vectors for map | `bbox, altitude_m, resolution` | `{ vectors: WindVector[] }` (u/v components) |
| `get_wind_at_altitude` | Vertical wind profile | `latitude, longitude` | `{ profile: WindProfile[] }` (200/500/800/1200m) |
| `get_wind_forecast` | 24-hour wind time series | `latitude, longitude, altitude_m` | `{ forecast: WindForecastPoint[] }` |

**Data source**: Open-Meteo pressure-level API (public, no auth)

**Altitude mapping**: 200m→1000hPa, 500m→950hPa, 800m→925hPa, 1200m→850hPa

---

### open-meteo (not implemented — planned for future)

> **Note**: The open-meteo MCP server was planned but not implemented. Weather-related queries are currently handled by the backend's `get_weather` tool which queries KQL `weather_observations` and by the `skynav-wind` MCP server for wind data via Open-Meteo API.

| Tool | Description | Status |
|------|-------------|--------|
| `get_weather` | Current weather conditions | ⏳ Planned |
| `get_forecast` | Multi-day weather forecast | ⏳ Planned |
| `get_air_quality` | Air quality index (PM2.5, PM10) | ⏳ Planned |
| `geocode_location` | Location name → GPS coords | ✅ Available in backend (via Nominatim) |
| `get_sunrise_sunset` | Dawn/dusk/golden hour times | ⏳ Planned |

---

## UI Components Reference

### React Components

| Component | File | Description |
|-----------|------|-------------|
| **FleetMap** | `FleetMap.tsx` | Leaflet map with balloon markers, trajectories, weather overlays |
| **BalloonMarker** | `BalloonMarker.tsx` | Custom SVG balloon icon with 4 states (airborne/grounded/alert/descending), CSS rotation by heading |
| **BalloonDetail** | `BalloonDetail.tsx` | Slide-in panel with 4 tabs (Info, History, Alerts, Weather) |
| **FlightPath** | `FlightPath.tsx` | Polyline colored by altitude (green → yellow → red gradient) |
| **AlertPanel** | `AlertPanel.tsx` | Active alerts panel with severity badges and acknowledge buttons |
| **StatusBar** | `StatusBar.tsx` | Global status bar (balloon counters, last update, connection indicator) |
| **AgentSidebar** | `AgentSidebar.tsx` | CopilotKit sidebar with chat and generative UI cards |
| **WeatherOverlays** | `WeatherOverlays.tsx` | 4 weather layers (wind particles, radar, temperature, clouds) |
| **WeatherToolbar** | `WeatherToolbar.tsx` | Toggle buttons for weather layers |
| **OntologyViewer** | `OntologyViewer.tsx` | Force-directed graph of entities and relationships |
| **OntologyDetail** | `OntologyDetail.tsx` | Entity detail panel with properties and relationships table |

### Custom Hooks

| Hook | File | Description |
|------|------|-------------|
| **useTelemetry** | `useTelemetry.ts` | Real-time KQL polling every 5 seconds, returns `fleetData` |
| **useFleetState** | `useFleetState.ts` | `useCoAgent<SkyNavAgentState>` for bidirectional state sync |
| **useFabricContext** | `useFabricContext.ts` | Fabric workspace context (auth token, workspace ID) |

---

## Data Sources

### 1. KQL Eventhouse (Provided)

**Configuration**:
- `SKYNAV_EVENTHOUSE_CLUSTER_URL`: Eventhouse cluster URL
- `SKYNAV_EVENTHOUSE_DATABASE`: Database name (e.g., `skynav_telemetry`)

**Tables**:
- `balloon_telemetry`: 14-field telemetry records (see `specs/001-iot-telemetry-simulator/contracts/telemetry-payload.md`)
- `flight_alerts`: Activator-generated alerts
- `weather_observations`: Historical weather data

**Access**: Read-only via Azure Data Explorer SDK, Fabric Managed Identity auth

---

### 2. Fabric IQ Ontology (Provided)

**Configuration**:
- `SKYNAV_ONTOLOGY_API_URL`: Fabric IQ API endpoint
- `SKYNAV_ONTOLOGY_NAME`: Ontology name (e.g., `skynav`)

**Entity types**:
1. **Balloon**: balloon_id, registration, envelope_volume_m3, max_payload_kg
2. **Pilot**: pilot_id, name, license_number, certifications[]
3. **Flight**: flight_id, balloon_id, pilot_id, departure_time, landing_time
4. **Site**: site_id, name, latitude, longitude, surface_type, approved
5. **RestrictedZone**: zone_id, name, zone_type, min/max_altitude_m, geometry (GeoJSON)
6. **WeatherWindow**: window_id, start_time, end_time, flyability_score

**Access**: REST API with Bearer token auth (Fabric workspace context)

---

### 3. Open-Meteo API (Public)

**Endpoints**:
- Weather forecast: `https://api.open-meteo.com/v1/forecast`
- Pressure-level wind: `&hourly=windspeed_{pressure}hPa,winddirection_{pressure}hPa&models=gfs_seamless`
- Air quality: `https://air-quality-api.open-meteo.com/v1/air-quality`

**No authentication required**

---

### 4. External APIs

- **RainViewer**: Precipitation radar tiles
- **Nominatim**: Geocoding (with User-Agent header)
- **sunrise-sunset.org**: Dawn/dusk times

---

## Acceptance Criteria

### Functional

- [ ] All 4 demo scenarios execute successfully end-to-end
- [ ] All 15 MCP tools return valid JSON responses (3 servers: data, ontology, wind)
- [ ] Balloon markers animate smoothly (rotation, position interpolation)
- [ ] Weather overlays render correctly (wind particles, radar, heatmap, clouds)
- [ ] Ontology viewer displays all 6 entity types with relationships
- [ ] Agent state sync works bidirectionally (map ↔ agent)
- [ ] Generative UI cards render with correct data
- [ ] Activator webhook triggers auto-rerouting workflow
- [ ] Flight plan flyability scoring is accurate (≥80% for optimal conditions)
- [ ] Restricted zone checks return correct violations

### UI/UX

- [ ] Custom balloon SVG icons are crisp at all zoom levels
- [ ] Map is responsive (tablet + desktop)
- [ ] Sidebar is resizable (30-50% width)
- [ ] All components follow Fluent UI design system
- [ ] Dark/light theme sync with Fabric workspace
- [ ] Loading states for all async operations
- [ ] Error messages are user-friendly
- [ ] Accessibility: keyboard navigation, ARIA labels, screen reader support

### Performance

- [ ] Map renders 10+ balloons at 60 FPS
- [ ] Telemetry polling has <100ms latency
- [ ] MCP tool calls complete within 2 seconds (95th percentile)
- [ ] Weather overlay particles animate smoothly (no jank)
- [ ] Ontology graph renders 50+ nodes without lag

### Security

- [ ] No hardcoded secrets in source code
- [ ] All Fabric API calls use Bearer token auth
- [ ] Backend validates Fabric tokens via middleware
- [ ] CORS restricted to `skynav.fredgis.com` in production
- [ ] Environment variables required: `SKYNAV_*` prefix

### Testing

- [ ] ≥80% code coverage (Vitest)
- [ ] All MCP tools have unit tests with mocked HTTP
- [ ] React components have integration tests (React Testing Library)
- [ ] AG-UI bridge has event translation tests
- [ ] Backend routes have HTTP endpoint tests (Supertest)
- [ ] No TypeScript `any` types
- [ ] ESLint passes with zero warnings

---

## Non-Functional Requirements

### Scalability

- Support 50+ concurrent users (AG-UI SSE connections)
- Handle 100+ balloons in fleet without UI degradation
- Cache ontology entities with 5-minute TTL

### Reliability

- Auto-reconnect on KQL connection loss (exponential backoff)
- Graceful degradation: map works without agent, agent works without ontology
- Webhook idempotency (duplicate alerts ignored)

### Observability

- Structured logging (JSON format) for all MCP tool calls
- Health check endpoint (`/health`) for load balancers
- Telemetry metrics: tool call latency, error rate, active connections

### Maintainability

- Modular MCP servers (each server in separate directory)
- Shared types in `src/Workload/Frontend/src/lib/types.ts`
- Co-located tests (next to source files)
- API contracts documented in `specs/006-skynav-agent/contracts/`

### Compliance

- GDPR: No PII stored beyond session duration
- Fabric Terms of Service: No data exfiltration outside Fabric workspace
- Open-Meteo Fair Use: Max 10,000 requests/day per IP

---

## References

| Document | Location |
|----------|----------|
| Development plan | `specs/006-skynav-agent/plan.md` |
| Task list | `specs/006-skynav-agent/tasks.md` |
| MCP contracts | `specs/006-skynav-agent/contracts/*.contract.md` |
| Telemetry schema | `specs/001-iot-telemetry-simulator/contracts/telemetry-payload.md` |
| Architecture docs | `docs/architecture.md` |
| Deployment guide | `docs/deployment.md` |
| Agent persona | `AGENTS.md` |

---

**Status**: ✅ Implementation complete — all phases done, documentation in progress
