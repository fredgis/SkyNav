# SkyNav Agent — Architecture

## Overview

SkyNav Agent is a Microsoft Fabric workload that embeds three experiences inside the Fabric portal: a real-time balloon fleet map, a conversational agent sidebar, and an ontology viewer. The frontend runs in a Fabric iframe at `skynav.fredgis.com`.

The active conversational path is now:

`AgentSidebar.tsx` → `POST /api/chat` → `SkyNavAgent` → **GPT-5.2 deployed in Microsoft AI Foundry** (accessed through the Azure OpenAI-compatible endpoint configured by `SKYNAV_AZURE_OPENAI_ENDPOINT` / `SKYNAV_AZURE_OPENAI_MODEL`) → backend tools / KQL / geocoding → JSON reply rendered in the sidebar.

`/api/copilotkit` and `CopilotRuntime` are still present for compatibility and future streaming scenarios, but the primary user-facing chat path is the custom headless sidebar. MCP is still not the primary transport layer of the chat UX, but `skynav-wind` is now invoked additively from the backend for external Open-Meteo weather and wind lookups.

The KQL Eventhouse and Fabric IQ ontology are **pre-existing resources** provided by the Fabric workspace. This workload only reads from them. The ontology viewer does not call undocumented entity endpoints directly; it reads the deployed ontology definition through Fabric's `getDefinition` flow and transforms it into graph-friendly frontend data.

### Key Design Decisions (post code-review)

| Decision | Rationale |
|----------|-----------|
| **Single source of truth** for types | `src/shared/types.ts` — imported by Frontend, Backend, and MCP servers |
| **Unified TTL cache** | `src/shared/ttl-cache.ts` — replaces 3 separate cache implementations, max 200 entries |
| **Custom SkyNav agent + GPT-5.2 in Microsoft AI Foundry** | `SkyNavAgent` executes domain tools server-side and calls the `gpt-5.2` deployment exposed through the Azure OpenAI-compatible Foundry endpoint |
| **Headless chat UI** | `AgentSidebar.tsx` posts directly to `/api/chat` — avoids the failing Copilot message accept path while keeping the custom UI |
| **Additive MCP weather bridge** | `SkyNavAgent` now delegates external weather and wind requests to `skynav-wind` over stdio MCP without replacing the current direct KQL/geocoding tool path |
| **Selective state bridge** | `useFleetState()` keeps map-command state in `useCoAgent`, but bulk fleet telemetry is no longer mirrored into co-agent state every 5 seconds |
| **Visibility-aware polling** | Telemetry polling runs only while the map tab is active and resumes with an immediate refresh when the user returns to the map |
| **KQL sanitization** | `kql-sanitizer.ts` validates balloon_id regex + escapes strings before KQL interpolation |
| **Selective route auth** | `fabricAuthMiddleware` (jose JWKS) on telemetry/ontology, `webhookAuthMiddleware` on webhook, Copilot runtime currently exposed behind rate limiting only |
| **CORS restricted** | Production: only `skynav.fredgis.com` + `*.fabric.microsoft.com` |
| **No client secrets** | JWT validated via JWKS public keys (jose), KQL via Managed Identity, GPT-5.2 in Microsoft AI Foundry via `DefaultAzureCredential` + `getBearerTokenProvider`, Fabric IQ Ontology via MI fallback — zero API keys |
| **Rate limiting** | `express-rate-limit` — 3 tiers: `/api/chat` (40/min), `/api/copilotkit` (180/min), `/api/webhook` (30/min). All per-IP, 60s sliding window. See [Rate Limiting](#rate-limiting) section below |
| **Responsive trajectory rendering** | `BalloonTrajectory.tsx` samples long histories, draws a single route line, and renders only departure/arrival balloon markers |
| **Deep health check** | `/health` checks KQL reachability, Fabric IQ, MCP config, env vars — returns structured JSON |
| **NODE_ENV strict** | `=== "development"` for auth bypass (not `!== "production"`) — default-deny in unknown environments |
| **Timing-safe webhook** | `crypto.timingSafeEqual` for HMAC secret comparison — prevents timing side-channel |
| **Centralized env keys** | `REQUIRED_ENV_KEYS` exported from `types/index.ts` — single source of truth for health check and config validation |
| **Zod webhook validation** | `ActivatorPayloadSchema` validates webhook body with Zod — prevents log injection and type confusion |
| **Error sanitization** | Upstream Fabric IQ error bodies never forwarded to clients in production — prevents internal detail leakage |
| **Trust proxy** | `app.set("trust proxy", 1)` — rate limiting uses real client IP behind Azure App Service |

### Color Legend (all diagrams)

| Color | Hex | Meaning |
|-------|-----|---------|
| 🟦 Blue | `#1565c0` | Fabric / Data |
| 🟩 Green | `#2ea44f` | Frontend |
| 🟧 Orange | `#e36209` | Backend |
| 🟪 Purple | `#8957e5` | MCP / AI |
| 🟫 Indigo | `#6e5494` | External APIs |
| 🔴 Red | `#d73a49` | Alerts |
| 🟢 Teal | `#0d9488` | Shared packages |

---

## System Architecture

```mermaid
graph TB
    subgraph Fabric[" Microsoft Fabric Portal "]
        FabricIframe["Fabric iframe"]
    end

    subgraph Frontend[" Frontend — skynav.fredgis.com "]
        Main["main.tsx — bootstrap()"]
        UI["index.ui.tsx"]
        Worker["index.worker.ts"]
        Main -->|initializeUI| UI
        Main -->|initializeWorker| Worker

        subgraph ReactApp[" React 18 + Fluent UI "]
            App["App.tsx"]
            MapTab["🗺️ Map View"]
            OntoTab["🧠 Ontology View"]
            Sidebar["💬 AgentSidebar.tsx<br/>(headless Copilot chat)"]
        end

        subgraph MapComponents[" Map Components "]
            FleetMap["FleetMap.tsx<br/>(Leaflet + OSM)"]
            BalloonMarker["BalloonMarker.tsx<br/>(SVG icons × 4 states)"]
            FlightPath["BalloonTrajectory.tsx<br/>(sampled line + endpoints)"]
            FlightProjection["FlightProjection.tsx"]
            LandingSite["LandingSiteMarker.tsx"]
        end

        subgraph WeatherLayers[" Weather Overlays "]
            WindLayer["WindLayer.tsx<br/>(Canvas 2000 particles)"]
            Radar["RadarOverlay.tsx<br/>(RainViewer tiles)"]
            TempHeat["TemperatureHeatmap.tsx"]
            Clouds["CloudCoverOverlay.tsx"]
        end

        subgraph OntologyComponents[" Ontology Viewer "]
            OntologyGraph["OntologyGraph.tsx<br/>(d3-force SVG)"]
            OntologyDetail["OntologyDetail.tsx"]
            OntologySearch["OntologySearch.tsx"]
        end

        subgraph AgentUI[" Agent Integration "]
            GenerativeUI["GenerativeUI.tsx<br/>(4 card types)"]
            FleetState["useFleetState.ts<br/>(useCoAgent)"]
            ChatSuggestions["useChatSuggestions.ts"]
        end
    end

    subgraph SharedPkg[" Shared "]
        SharedTypes["types.ts<br/>(BalloonTelemetry, SkyNavAgentState)"]
        TTLCache["ttl-cache.ts<br/>(bounded cache utility)"]
    end

    subgraph Backend[" Backend — :5002 "]
        Express["Express"]

        subgraph Routes[" Routes "]
            ChatRoute["/api/chat<br/>(direct JSON chat)"]
            CopilotKit["/api/copilotkit<br/>(CopilotRuntime stream)"]
            Telemetry["/api/telemetry"]
            Webhook["/api/webhook/activator"]
            OntologyProxy["/api/ontology"]
            Health["/health"]
        end

        FabricAuth["fabric-auth.ts<br/>(jose JWKS)"]
        WebhookAuth["webhook-auth.ts<br/>(HMAC)"]
        SessionRegistry["session-registry.ts<br/>(SSE broadcast)"]
        SkyNavAgent["SkyNavAgent<br/>(tool loop + orchestration)"]
        CopilotRuntime["CopilotRuntime<br/>(compatibility stream path)"]
    end

    subgraph MCP[" MCP Servers — wind active, others adjacent "]
        DataMCP["skynav-data-mcp<br/>7 tools"]
        OntologyMCP["skynav-ontology-mcp<br/>5 tools"]
        WindMCP["skynav-wind-mcp<br/>4 tools"]
    end

    subgraph External[" External Data Sources "]
        Eventhouse[("KQL Eventhouse<br/>balloon_telemetry")]
        FabricIQ[("Fabric IQ API<br/>6 entity ontology")]
        Foundry["GPT-5.2<br/>(Microsoft AI Foundry)"]
        OpenMeteo["Open-Meteo API"]
        RainViewer["RainViewer API"]
        Nominatim["Nominatim"]
        NOTAM["SIA/ICAO NOTAMs"]
    end

    subgraph Activator[" Fabric Activator "]
        Rules["Alert Rules<br/>(wind > 25 km/h, propane < 20%)"]
    end

    FabricIframe --> UI
    UI --> ReactApp
    Worker -.->|Fabric SDK| FabricIframe

    App --> MapTab & OntoTab & Sidebar

    MapTab --> FleetMap
    FleetMap --> BalloonMarker & FlightPath & FlightProjection & LandingSite
    FleetMap --> WindLayer & Radar & TempHeat & Clouds

    OntoTab --> OntologyGraph
    OntologyGraph --> OntologyDetail & OntologySearch

    Sidebar --> GenerativeUI & FleetState & ChatSuggestions

    Sidebar -->|JSON chat| ChatRoute
    ChatRoute --> SkyNavAgent
    CopilotKit --> CopilotRuntime
    CopilotRuntime --> SkyNavAgent

    FabricAuth --> Telemetry & OntologyProxy
    WebhookAuth --> Webhook
    SessionRegistry --> CopilotKit & Webhook

    SharedTypes -.->|imports| FleetState & DataMCP
    TTLCache -.->|imports| OntologyMCP

    DataMCP -->|KQL| Eventhouse
    DataMCP -->|HTTP| NOTAM
    OntologyMCP -->|REST| FabricIQ
    WindMCP -->|HTTP| OpenMeteo
    SkyNavAgent -->|KQL tools| Eventhouse
    SkyNavAgent -->|MCP weather/wind| WindMCP
    SkyNavAgent -->|geocode| Nominatim
    SkyNavAgent -->|LLM calls| Foundry
    Radar -->|tiles| RainViewer

    OntologyProxy -->|REST getDefinition| FabricIQ
    Telemetry -->|KQL| Eventhouse

    Rules -->|POST webhook| Webhook

    %% Subgraphs — transparent containers
    style Fabric fill:transparent,stroke:#1565c0,stroke-width:2px,color:#1565c0
    style Frontend fill:transparent,stroke:#2ea44f,stroke-width:2px,color:#2ea44f
    style ReactApp fill:transparent,stroke:#2ea44f,stroke-dasharray:4,color:#555
    style MapComponents fill:transparent,stroke:#2ea44f,stroke-dasharray:4,color:#555
    style WeatherLayers fill:transparent,stroke:#2ea44f,stroke-dasharray:4,color:#555
    style OntologyComponents fill:transparent,stroke:#2ea44f,stroke-dasharray:4,color:#555
    style AgentUI fill:transparent,stroke:#2ea44f,stroke-dasharray:4,color:#555
    style Backend fill:transparent,stroke:#e36209,stroke-width:2px,color:#e36209
    style Routes fill:transparent,stroke:#e36209,stroke-dasharray:4,color:#555
    style MCP fill:transparent,stroke:#8957e5,stroke-width:2px,color:#8957e5
    style External fill:transparent,stroke:#6e5494,stroke-width:2px,color:#6e5494
    style Activator fill:transparent,stroke:#d73a49,stroke-width:2px,color:#d73a49
    style SharedPkg fill:transparent,stroke:#0d9488,stroke-width:2px,color:#0d9488

    %% Nodes — bold colored rectangles
    style FabricIframe fill:#1565c0,stroke:#0d47a1,color:#fff
    style UI fill:#2ea44f,stroke:#238636,color:#fff
    style Worker fill:#2ea44f,stroke:#238636,color:#fff
    style App fill:#2ea44f,stroke:#238636,color:#fff
    style MapTab fill:#2ea44f,stroke:#238636,color:#fff
    style OntoTab fill:#2ea44f,stroke:#238636,color:#fff
    style Sidebar fill:#2ea44f,stroke:#238636,color:#fff
    style FleetMap fill:#2ea44f,stroke:#238636,color:#fff
    style BalloonMarker fill:#2ea44f,stroke:#238636,color:#fff
    style FlightPath fill:#2ea44f,stroke:#238636,color:#fff
    style FlightProjection fill:#2ea44f,stroke:#238636,color:#fff
    style LandingSite fill:#2ea44f,stroke:#238636,color:#fff
    style WindLayer fill:#2ea44f,stroke:#238636,color:#fff
    style Radar fill:#2ea44f,stroke:#238636,color:#fff
    style TempHeat fill:#2ea44f,stroke:#238636,color:#fff
    style Clouds fill:#2ea44f,stroke:#238636,color:#fff
    style OntologyGraph fill:#2ea44f,stroke:#238636,color:#fff
    style OntologyDetail fill:#2ea44f,stroke:#238636,color:#fff
    style OntologySearch fill:#2ea44f,stroke:#238636,color:#fff
    style GenerativeUI fill:#2ea44f,stroke:#238636,color:#fff
    style FleetState fill:#2ea44f,stroke:#238636,color:#fff
    style ChatSuggestions fill:#2ea44f,stroke:#238636,color:#fff
    style Express fill:#e36209,stroke:#c24e00,color:#fff
    style ChatRoute fill:#e36209,stroke:#c24e00,color:#fff
    style CopilotKit fill:#e36209,stroke:#c24e00,color:#fff
    style Telemetry fill:#e36209,stroke:#c24e00,color:#fff
    style Webhook fill:#d73a49,stroke:#b31d28,color:#fff
    style OntologyProxy fill:#e36209,stroke:#c24e00,color:#fff
    style Health fill:#e36209,stroke:#c24e00,color:#fff
    style FabricAuth fill:#e36209,stroke:#c24e00,color:#fff
    style WebhookAuth fill:#d73a49,stroke:#b31d28,color:#fff
    style SessionRegistry fill:#e36209,stroke:#c24e00,color:#fff
    style SkyNavAgent fill:#8957e5,stroke:#6e40c9,color:#fff
    style CopilotRuntime fill:#8957e5,stroke:#6e40c9,color:#fff
    style DataMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style OntologyMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style WindMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style Eventhouse fill:#1565c0,stroke:#0d47a1,color:#fff
    style FabricIQ fill:#1565c0,stroke:#0d47a1,color:#fff
    style Foundry fill:#8957e5,stroke:#6e40c9,color:#fff
    style OpenMeteo fill:#6e5494,stroke:#553c7b,color:#fff
    style RainViewer fill:#6e5494,stroke:#553c7b,color:#fff
    style Nominatim fill:#6e5494,stroke:#553c7b,color:#fff
    style NOTAM fill:#6e5494,stroke:#553c7b,color:#fff
    style Rules fill:#d73a49,stroke:#b31d28,color:#fff
    style SharedTypes fill:#0d9488,stroke:#0f766e,color:#fff
    style TTLCache fill:#0d9488,stroke:#0f766e,color:#fff
```

---

## Current Runtime Flows

### 1. User-facing chat path (current production flow)

```mermaid
sequenceDiagram
    autonumber
    participant User as 👤 User
    participant FE as 🌐 AgentSidebar
    participant BE as ⚙️ /api/chat
    participant Agent as 🤖 SkyNavAgent
    participant Foundry as 🧠 GPT-5.2 (Microsoft AI Foundry)
    participant KQL as 📊 KQL Eventhouse
    participant WindMCP as 🟪 skynav-wind MCP
    participant Meteo as 🌤️ Open-Meteo
    participant GEO as 📍 Geocoding

    User->>FE: Ask fleet / weather / focus question
    FE->>BE: POST /api/chat {messages}
    BE->>Agent: skynavAgent.respond(history)
    Agent->>Foundry: chat completion + tool calling
    Foundry-->>Agent: tool request
    Agent->>KQL: Query telemetry / alerts / weather
    Agent->>WindMCP: External weather / wind lookup
    WindMCP->>Meteo: Open-Meteo HTTP request
    Meteo-->>WindMCP: weather / wind data
    WindMCP-->>Agent: structured weather / wind result
    Agent->>GEO: Geocode location if needed
    KQL-->>Agent: structured data
    GEO-->>Agent: lat/lng
    Agent->>Foundry: tool results
    Foundry-->>Agent: final answer
    Agent-->>BE: plain assistant reply
    BE-->>FE: JSON { reply }
    FE->>FE: Render markdown + optional map focus
```

### 2. Ontology viewer path (current production flow)

```mermaid
sequenceDiagram
    autonumber
    participant FE as 🌐 OntologyViewer
    participant BE as ⚙️ /api/ontology
    participant MI as 🪪 Managed Identity
    participant IQ as 🏢 Fabric Ontology API

    FE->>BE: GET /api/ontology/entities
    BE->>MI: acquire token for analysis.windows.net/powerbi/api
    MI-->>BE: Bearer token
    BE->>IQ: POST /ontologies/{id}/getDefinition
    IQ-->>BE: 202 Accepted + operation id
    BE->>IQ: Poll operation result
    IQ-->>BE: ontology definition parts
    BE->>BE: decode base64 + transform entity/relationship graph
    BE-->>FE: entities + relationships JSON
    FE->>FE: render d3-force ontology graph
```

### Current active server-side tools

The active production chat loop does **not** dispatch through the repository MCP servers. The user-facing path currently uses the tools implemented directly inside `SkyNavAgent`:

| Tool | Purpose | Data Source |
|---|---|---|
| `get_fleet_status` | Latest fleet positions and operational metrics | KQL Eventhouse |
| `get_balloon_detail` | Telemetry history and operational metrics for one balloon | KQL Eventhouse |
| `get_active_alerts` | Active alerts filtered by balloon or severity | KQL Eventhouse |
| `get_weather` | Latest weather observations near a point | KQL Eventhouse |
| `geocode_location` | Convert a place name into map coordinates | Geocoding backend helper |
| `get_external_weather` | Current external weather at a specific latitude/longitude | `skynav-wind` MCP → Open-Meteo |
| `get_wind_at_altitude` | Wind profile at multiple altitude levels for a point | `skynav-wind` MCP → Open-Meteo |
| `get_wind_forecast` | 24-hour wind forecast at a point and altitude | `skynav-wind` MCP → Open-Meteo |

The data and ontology MCP servers remain valuable repository assets and future integration points, but `skynav-wind` is now an **active additive dependency** of the backend chat path for external weather and wind.

---

## Deployment Architecture

```mermaid
graph TB
    subgraph Azure[" Azure "]
        SWA["Azure Static Web App<br/>skynav.fredgis.com<br/>(Frontend dist/)"]
        AppSvc["Azure App Service<br/>skynav-backend.azurewebsites.net<br/>(Backend API + SkyNavAgent + wind MCP bridge)"]
        Foundry["Microsoft AI Foundry<br/>GPT-5.2 deployment<br/>(Azure OpenAI-compatible endpoint)"]
    end

    subgraph Fabric[" Microsoft Fabric "]
        Portal["Fabric Portal"]
        EH[("Eventhouse<br/>skynav_telemetry")]
        IQ[("Fabric IQ<br/>SkyNav_Fleet_Ontology")]
        Act["Activator<br/>(alert rules)"]
        Admin["Admin Portal<br/>(NuGet upload)"]
    end

    OpenMeteo["Open-Meteo API"]

    subgraph EntraID[" Entra ID "]
        AAD["AAD App Registration<br/>SKYNAV_AAD_CLIENT_ID"]
    end

    NuGet["Org.SkyNavAgent.nupkg"]

    Portal -->|iframe| SWA
    SWA -->|/api/*| AppSvc
    AppSvc -->|KQL| EH
    AppSvc -->|REST| IQ
    AppSvc -->|chat completions / tool loop| Foundry
    AppSvc -->|stdio MCP bridge| OpenMeteo
    Act -->|webhook| AppSvc
    NuGet -->|upload| Admin
    AAD -->|auth| SWA
    AAD -->|auth| AppSvc

    %% Subgraphs — transparent
    style Azure fill:transparent,stroke:#e36209,stroke-width:2px,color:#e36209
    style Fabric fill:transparent,stroke:#1565c0,stroke-width:2px,color:#1565c0
    style EntraID fill:transparent,stroke:#2ea44f,stroke-width:2px,color:#2ea44f

    %% Nodes — bold fills
    style SWA fill:#2ea44f,stroke:#238636,color:#fff
    style AppSvc fill:#e36209,stroke:#c24e00,color:#fff
    style Foundry fill:#8957e5,stroke:#6e40c9,color:#fff
    style Portal fill:#1565c0,stroke:#0d47a1,color:#fff
    style EH fill:#1565c0,stroke:#0d47a1,color:#fff
    style IQ fill:#8957e5,stroke:#6e40c9,color:#fff
    style Act fill:#d73a49,stroke:#b31d28,color:#fff
    style Admin fill:#1565c0,stroke:#0d47a1,color:#fff
    style AAD fill:#2ea44f,stroke:#238636,color:#fff
    style NuGet fill:#e36209,stroke:#c24e00,color:#fff
    style OpenMeteo fill:#6e5494,stroke:#553c7b,color:#fff
```

### Environment Variables

| Variable | Source | Used By |
|----------|--------|---------|
| `SKYNAV_EVENTHOUSE_CLUSTER_URL` | Fabric workspace | skynav-data-mcp, Backend /api/telemetry |
| `SKYNAV_EVENTHOUSE_DATABASE` | Fabric workspace | skynav-data-mcp, Backend /api/telemetry |
| `SKYNAV_ONTOLOGY_API_URL` | Fabric workspace | skynav-ontology-mcp, Backend /api/ontology |
| `SKYNAV_ONTOLOGY_NAME` | Fabric workspace | skynav-ontology-mcp, Backend /api/ontology |
| `SKYNAV_AAD_CLIENT_ID` | Entra ID | Frontend auth, Backend JWKS audience validation |
| `SKYNAV_AAD_TENANT_ID` | Entra ID | Backend JWKS endpoint + issuer validation |
| `SKYNAV_AZURE_OPENAI_ENDPOINT` | Microsoft AI Foundry / Azure OpenAI | Backend `AzureOpenAI` client target endpoint |
| `SKYNAV_AZURE_OPENAI_MODEL` | Microsoft AI Foundry | Backend deployment name (default: `gpt-5.2`) |
| `SKYNAV_WEBHOOK_SECRET` | Infra (secret) | Backend webhook-auth.ts (HMAC validation) |
| `SKYNAV_DOMAIN` | DNS | Fabric Manifest, Static Web App |
| `PORT` | Infra | Backend Express (default: 5002) |
| `NODE_ENV` | Infra | Backend auth mode: `development` (bypassed) or `production` (JWT enforced) |
| `VITE_API_URL` | Build-time | Frontend `lib/api-config.ts` — prefixes all API calls to backend (avoids SWA relative 404s) |

---

## Ontology Model

```mermaid
erDiagram
    Balloon ||--o{ Flight : "uses_balloon"
    Pilot ||--o{ Flight : "piloted_by"
    Pilot }o--o{ Balloon : "certified_for"
    Flight }o--|| Site : "departs_from"
    Flight }o--|| Site : "lands_at"
    Flight }o--|| WeatherWindow : "conditions"
    Site }o--o{ RestrictedZone : "near_zones"

    Balloon {
        string balloon_id PK "🎈"
        string name
        string model
        float envelope_volume_m3
        int max_passengers
        string status
    }

    Pilot {
        string pilot_id PK "👨‍✈️"
        string name
        string license_number
        float total_flight_hours
        string status
    }

    Flight {
        string flight_id PK "🛫"
        date planned_date
        int passenger_count
        string status
        json route_geojson
    }

    Site {
        string site_id PK "📍"
        string name
        string type
        float latitude
        float longitude
        int max_balloons
    }

    RestrictedZone {
        string zone_id PK "🚫"
        string name
        string zone_type
        json geometry_geojson
        float floor_m
        float ceiling_m
    }

    WeatherWindow {
        string window_id PK "🌤️"
        date date
        time window_start
        time window_end
        float wind_speed_kmh
        float cloud_cover_pct
        int flyability_score
    }
```

---

## Telemetry Schema

14 fields per record, emitted every 5 seconds per balloon from the IoT simulator into KQL Eventhouse:

| Field | Type | Range |
|-------|------|-------|
| `balloon_id` | string | e.g. "B-001" |
| `timestamp` | datetime | ISO 8601 UTC |
| `latitude` | float | 47.0 – 47.5 |
| `longitude` | float | 0.5 – 1.5 |
| `altitude_m` | float | 0 – 2000 |
| `heading_deg` | float | 0 – 360 |
| `speed_kmh` | float | 0 – 30 |
| `wind_speed_kmh` | float | 0 – 50 |
| `wind_direction_deg` | float | 0 – 360 |
| `temperature_c` | float | -10 – 40 |
| `propane_level_pct` | float | 0 – 100 |
| `passenger_count` | int | 0 – 12 |
| `flight_phase` | enum | preflight, ascending, cruising, descending, landed |
| `pilot_name` | string | e.g. "Marie Dupont" |

Bounding box: Loire Valley (lat 47.0–47.5, lon 0.5–1.5).

---

## Agent State (Bidirectional)

```mermaid
stateDiagram-v2
    classDef stateStyle fill:#1565c0,stroke:#0d47a1,color:#fff
    classDef agentFlow fill:#8957e5,stroke:#6e40c9,color:#fff
    classDef uiFlow fill:#2ea44f,stroke:#238636,color:#fff

    state SkyNavAgentState {
        selectedBalloonId: string|null
        fleetData: BalloonTelemetry[]
        activeAlerts: FlightAlert[]
        mapCenter: {lat,lng}|null
        mapZoom: number|null
        weatherLayers: {radar,wind,temp,clouds}
        activeTab: "map"|"ontology"
    }

    [*] --> SkyNavAgentState

    state "🤖 Agent → UI" as AgentToUI {
        state "get_balloon_detail result" as T1
        state "STATE_DELTA: selectedBalloonId + mapCenter" as T2
        T1 --> T2: 🗺️ map zooms to balloon
    }

    state "👆 UI → Agent" as UIToAgent {
        state "User clicks balloon marker" as U1
        state "useCoAgent updates selectedBalloonId" as U2
        U1 --> U2: 🤖 agent sees selection
    }

    class SkyNavAgentState stateStyle
    class AgentToUI agentFlow
    class UIToAgent uiFlow
```

The `useCoAgent<SkyNavAgentState>` hook synchronizes command-oriented state between the AI agent and the React frontend. When the agent updates selection-related state, a `STATE_DELTA` event updates `selectedBalloonId` and `mapCenter` so the map pans automatically. When the user clicks a balloon on the map, the state update flows back to the agent context. Since the P0/P1 freeze mitigation, the full `fleetData` payload is no longer mirrored into co-agent state on every 5-second telemetry poll.

---

## Conversational Agent — How It Works

### Architecture Chain

The agent uses **CopilotKit CopilotRuntime** as an available transport/runtime layer, but the primary domain behavior now lives in a custom `SkyNavAgent`. The frontend uses a custom headless `AgentSidebar` that calls `/api/chat` directly instead of the packaged CopilotKit UI.

```
User message (AgentSidebar)
    → POST /api/chat
        → chatRouter
            → skynavAgent.respond(history)
                → AzureOpenAI-compatible Microsoft AI Foundry deployment (`gpt-5.2` via Managed Identity)
                → SkyNavAgent executeTool() → KQL / backend data sources → LLM continues
            → JSON response → AgentSidebar renders assistant reply
```

The key runtime change from the latest debugging cycle is Azure endpoint normalization in `routes/copilotkit.ts`: the backend now strips any `/openai` or `/openai/v1` suffix from `SKYNAV_AZURE_OPENAI_ENDPOINT` before constructing `AzureOpenAI`, matching the SDK's expected resource endpoint shape.

### System Prompt

Le fichier `src/AGENTS.md` est chargé au démarrage et passé à `SkyNavAgent` comme system prompt. Il définit :

- **Persona** : gestionnaire de flotte de montgolfières, expert en dynamique de vol, météo, réglementations aéronautiques, intelligence géospatiale
- **Le comportement métier** attendu pour la flotte, la météo et les recommandations opérationnelles
- **Guidelines** : toujours vérifier météo + vent + zones restreintes + NOTAMs avant de recommander un vol
- **Aucune restriction géographique** — fonctionne pour toute zone d'opération

### Active Chat Tools

Le flux conversationnel actif repose actuellement sur les tools serveur exposés par `SkyNavAgent`, avec un bridge MCP additif pour la météo et le vent externes :

| Tool | Purpose | Data Source |
|---|---|---|
| `get_fleet_status` | Latest fleet positions and operational metrics | KQL Eventhouse |
| `get_balloon_detail` | Telemetry history and operational metrics for one balloon | KQL Eventhouse |
| `get_active_alerts` | Active alerts filtered by balloon or severity | KQL Eventhouse |
| `get_weather` | Latest weather observations near a point | KQL Eventhouse |
| `get_external_weather` | Current external weather at a point | `skynav-wind` MCP → Open-Meteo |
| `get_wind_at_altitude` | Wind profile across altitude levels | `skynav-wind` MCP → Open-Meteo |
| `get_wind_forecast` | 24h external wind evolution | `skynav-wind` MCP → Open-Meteo |

The repository still contains additional MCP servers under `src/mcp-servers/`. In the current production configuration, `skynav-wind` is now consumed additively by the backend agent, while the other MCP servers are not wired as `remoteActions` in `CopilotRuntime`.

### LLM Provider

Le modèle conversationnel principal est **GPT-5.2 déployé dans Microsoft AI Foundry** et consommé via l'API compatible Azure OpenAI. L'authentification est **keyless** :

1. `DefaultAzureCredential` (`@azure/identity`) détecte automatiquement le mode d'auth
2. `getBearerTokenProvider` acquiert un Bearer token pour le scope `https://cognitiveservices.azure.com/.default`
3. `AzureOpenAI` (package `openai`) utilise le token provider — aucune clé API
4. `OpenAIAdapter` (`@copilotkit/runtime`) wrape le client pour CopilotRuntime

En production → Managed Identity de l'App Service. En local → Azure CLI ou VS Code credentials.

Configuration : `SKYNAV_AZURE_OPENAI_ENDPOINT` (resource endpoint, normalized to origin) + `SKYNAV_AZURE_OPENAI_MODEL` (deployment name).

### Authentication & Token Flow

Le workload utilise **4 flux d'authentification distincts** selon la ressource cible. Comprendre ces flux est essentiel car les tokens ne sont pas interchangeables — chaque API attend une **audience** spécifique.

#### Vue d'ensemble

```mermaid
sequenceDiagram
    participant User as 👤 User (Fabric Portal)
    participant FE as 🌐 Frontend (SWA)
    participant SDK as 📦 workloadClient SDK
    participant BE as ⚙️ Backend (App Service)
    participant MI as 🪪 Managed Identity
    participant KQL as 📊 KQL Eventhouse
    participant IQ as 🏢 Fabric IQ (Ontology)
    participant AOAI as 🤖 GPT-5.2 (Microsoft AI Foundry)

    Note over User,SDK: Flux 1 — Token utilisateur (audience: app Entra ID)
    User->>FE: Browse workload dans Fabric
    FE->>SDK: acquireAccessToken({})
    SDK-->>FE: JWT (aud: api://d2e194bd-...)
    FE->>BE: GET /api/ontology/entities<br/>Authorization: Bearer <user-token>
    BE->>BE: fabricAuthMiddleware<br/>Valide JWT (jose JWKS)

    Note over BE,MI: Flux 2 — Managed Identity (audience: Power BI / Fabric backend API)
    BE->>MI: DefaultAzureCredential.getToken()<br/>scope: https://analysis.windows.net/powerbi/api/.default
    MI-->>BE: JWT (aud: https://analysis.windows.net/powerbi/api)
    BE->>IQ: POST /ontologies/{id}/getDefinition<br/>Authorization: Bearer <MI-token>
    IQ-->>BE: 202 Accepted + LRO result payload

    Note over BE,MI: Flux 3 — Managed Identity (audience: Cognitive Services)
    BE->>MI: getBearerTokenProvider()<br/>scope: https://cognitiveservices.azure.com/.default
    MI-->>BE: JWT (aud: cognitiveservices)
    BE->>AOAI: Chat completion (gpt-5.2)
    AOAI-->>BE: Response

    Note over BE,MI: Flux 4 — Managed Identity (audience: Kusto)
    BE->>MI: DefaultAzureCredential.getToken()<br/>scope: https://*.kusto.data.microsoft.com/.default
    MI-->>BE: JWT (aud: kusto)
    BE->>KQL: KQL query
    KQL-->>BE: Telemetry data
```

#### Pourquoi le token utilisateur ne peut pas appeler Fabric IQ directement

| Propriété | Token utilisateur (workloadClient) | Token Managed Identity |
|-----------|-----------------------------------|----------------------|
| **Acquis par** | `workloadClient.auth.acquireAccessToken({})` | `DefaultAzureCredential.getToken(scope)` |
| **Audience (aud)** | `api://d2e194bd-58d8-4fca-b700-439305c3b79e` (app Entra ID) | `https://analysis.windows.net/powerbi/api` |
| **Usage** | Valider l'identité de l'utilisateur côté backend | Appeler les APIs Fabric utilisées par l'ontologie |
| **Scope** | Implicite (défini par l'app registration) | Explicite (`https://analysis.windows.net/powerbi/api/.default`) |

Le SDK Fabric Workload (`@ms-fabric/workload-client`) émet un token **scopé pour l'application Entra ID**, pas pour l'API backend Power BI/Fabric. C'est par design : le workload backend valide d'abord l'identité de l'utilisateur avec ce token, puis utilise ses propres credentials (Managed Identity) pour appeler l'ontologie Fabric en backend.

> ⚠️ **Alternative OBO (On-Behalf-Of)** : Il serait théoriquement possible d'échanger le token utilisateur contre un token Fabric via le flux OBO, mais cela nécessiterait un client secret dans l'app registration, la permission déléguée `user_impersonation` sur l'API Fabric, et un flux plus complexe. La solution Managed Identity est plus simple et plus sécurisée (pas de secret à gérer).

#### Rôles requis pour la Managed Identity

| Ressource cible | Rôle requis | Comment l'attribuer |
|----------------|-------------|---------------------|
| **KQL Eventhouse** | `Viewer` sur la database | `.add database <db> viewers ('aadapp=<MI_ID>;<TENANT_ID>')` dans KQL Query Editor |
| **Fabric Workspace** (IQ Ontology) | `Member` ou `Contributor` | Fabric Portal → Workspace Settings → Manage access → Ajouter MI Principal ID |
| **Microsoft AI Foundry / Azure OpenAI** | `Cognitive Services User` | `az role assignment create --role "Cognitive Services User" --assignee-object-id <MI_ID>` |

#### Mode développement (`NODE_ENV=development`)

En dev, le middleware `fabricAuthMiddleware` ne valide pas le JWT :
- Si un Bearer token est présent → il est forwardé tel quel dans `req.fabricContext.token`
- Sinon → un stub `"dev-token"` est injecté (les APIs upstream échouent avec 401)

La route ontology détecte les tokens courts (<50 caractères) comme des stubs et bascule automatiquement sur `DefaultAzureCredential` (Managed Identity). En local, Azure CLI credentials sont utilisées si disponibles.

### Frontend Integration

Le Frontend conserve `@copilotkit/react-core` pour l'état co-agent et les actions génératives, mais la couche UI packagée n'est plus utilisée. `index.ui.tsx` et `AppWithCopilot.tsx` enveloppent toujours l'application avec `<CopilotKit runtimeUrl=... headers=...>`, tandis que `AgentSidebar.tsx` appelle désormais directement `/api/chat`.

| Hook | Usage |
|---|---|
| `useCoAgent<SkyNavAgentState>` | Synchronise uniquement l'état de commande agent ↔ UI (sélection balloon, map pan/zoom, alertes, couches météo) — la flotte temps réel complète n'est plus resynchronisée à chaque poll |
| `useCopilotAction` | 4 actions generative UI : `render_balloon_info`, `render_flight_plan`, `render_alert`, `render_scoring_table` |
| `useCopilotChatSuggestions` | Suggestions contextuelles selon l'état fleet (alertes actives, balloon sélectionné) |
| `useCopilotChat` | Conservé pour les intégrations Copilot existantes hors du flux principal de saisie utilisateur |

### Direct Chat Fallback

The user-facing sidebar now bypasses the failing Copilot message submission path:

- `AgentSidebar.tsx` manages local message history and loading state
- it posts `{ messages }` to `/api/chat`
- `chat.ts` validates the payload with Zod and delegates to `skynavAgent.respond()`
- `SkyNavAgent` reuses the same GPT-5.2 / Microsoft AI Foundry tool-calling loop as the streaming runtime, but returns a plain assistant string

### Trajectory Rendering

The selected-balloon route is now optimized for responsiveness:

- `useBalloonTrajectory.ts` clears stale route state immediately when the selection changes
- `BalloonTrajectory.tsx` samples long histories to a capped number of points before drawing
- only the departure and arrival balloon markers are rendered on the route
- `FleetMap.tsx` fits the map to the trajectory endpoints instead of every historical point

---

## Rate Limiting

The backend applies per-IP rate limiting via `express-rate-limit` on all API endpoints. All limiters use a **60-second sliding window** and skip failed requests.

| Route | Limiter | Limit | Rationale |
|-------|---------|-------|-----------|
| `/api/chat` | `chatRateLimiter` | **40 req/min** | User-initiated chat messages — bounded by typing speed |
| `/api/copilotkit` | `copilotRuntimeRateLimiter` | **180 req/min** | CopilotKit background traffic (state sync, suggestions) — intentionally higher because the SDK is chatty |
| `/api/webhook/activator` | `webhookRateLimiter` | **30 req/min** | Fabric Activator webhooks — low volume, high trust |

**Configuration**: All values are currently hardcoded in `src/Workload/Backend/src/index.ts` (lines 34–60). For production, consider externalizing to environment variables (`RATE_LIMIT_CHAT`, `RATE_LIMIT_COPILOT`, `RATE_LIMIT_WEBHOOK`).

**Trust proxy**: `app.set("trust proxy", 1)` ensures rate limiting uses the real client IP behind Azure App Service's reverse proxy, not the proxy IP.

---

## Fabric Extensibility Toolkit — Compliance Audit

An exhaustive compliance audit was performed against the [Microsoft Fabric Extensibility Toolkit conventions](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md) (`.ai/context/fabric-workload.md`, ~20 KB reference document covering Item Development Pattern, authentication, manifest, ribbon, layout, scripts, and design tokens). The reference architecture from [FabricPRA](https://github.com/fredgis/FabricPRA) — a working Fabric workload deployed as `FERemote` — was used as the baseline implementation model.

### Compliant Areas (5/10)

| Convention | Evidence | Source |
|---|---|---|
| **WorkloadClientAPI** | `bootstrap()` from `@ms-fabric/workload-client` in `main.tsx` lazy-loads `index.ui.tsx` (React root) and `index.worker.ts` (lifecycle handlers). The `workloadClient` is created inside `initialize()` — no custom facade needed (previous `lib/fabric-client.ts` was removed) | [fabric-workload.md §Authentication](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md) |
| **Manifest files** | `WorkloadManifest.xml` (root: `<WorkloadManifestConfiguration SchemaVersion="2.0.0">`, workload: `Org.SkyNavAgent`), `Product.json` (version `"1.100"`), `SkyNavDashboardItem.xml` (`<ItemManifestConfiguration SchemaVersion="2.0.0">`) + `.json` under `Manifest/items/SkyNavDashboard/` | [fabric-workload.md §Manifest](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md) |
| **Fluent UI v9** | `@fluentui/react-components` v9.54.0 — `FluentProvider`, `webLightTheme`, `Tab`, `TabList`, `Toolbar`, `ToolbarButton`, `Card`, `Badge`, `Spinner`, `SearchBox`, `Menu` used throughout the Frontend | [fabric-workload.md §UI Conventions](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md) |
| **Authentication** | Dual-mode controlled by `NODE_ENV`: in `development` auth is bypassed — if a real Bearer token is provided it is **forwarded** to upstream APIs (Fabric IQ), otherwise a stub token is used; in `production` the middleware validates Bearer JWT via jose JWKS (RS256, issuer + audience checks). Frontend uses `workloadClient.auth.acquireAccessToken()` inside the Fabric iframe (see `lib/auth-helper.ts`). See [README — Authentication Flow](./README.md#authentication-flow) | [fabric-workload.md §Security](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md) |
| **Entry points** | `main.tsx` calls `bootstrap({ initializeWorker, initializeUI })` — the Fabric SDK entry point that triggers the iframe handshake. `index.ui.tsx` exports `initialize(params)` (React root + navigation/action handlers). `index.worker.ts` exports `initialize(params)` (item lifecycle: onCreationSuccess, onCreationFailure, getItemSettings). Both follow the `FabricPRA` reference pattern | [fabric-workload.md §Development Workflow](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md) |

### Intentional Architectural Deviations (5/10)

| Convention | SkyNav Choice | Rationale |
|---|---|---|
| **Item Editor pattern** (`ItemDefinition.ts`, `ItemEditor.tsx`, `ItemEditorRibbon.tsx`, `EmptyView`, `DefaultView`) | Custom component architecture (`App.tsx`, `FleetMap.tsx`, `BalloonDetail.tsx`, `OntologyViewer.tsx`) | The standard Item Editor pattern is designed for **form-based CRUD editing** (create item → edit fields → save). SkyNav is a **real-time cartographic dashboard** with a Leaflet map, live WebSocket telemetry, and a conversational AI agent. The Item Editor shell would add an unnecessary abstraction layer that constrains the full-viewport map layout. |
| **Ribbon actions** (`homeToolbarActions`, `createSaveAction`, `createSettingsAction`) | Custom toolbars (`MapToolbar.tsx` with search/filters/center-fleet, `WeatherToolbar.tsx` with layer toggles) | SkyNav has no "save" concept — it reads live telemetry. Toolbar actions are domain-specific (toggle weather layers, filter by flight phase, search balloons by ID) and don't map to the standard save/settings ribbon pattern. |
| **Layout components** (`ItemEditorDefaultView`, `ItemEditorDetailView`) | Custom flex layout: full-height map + side panels + tabbed navigation | The `ItemEditorDefaultView` multi-panel layout assumes a property pane + content area. SkyNav needs a **full-viewport map** (react-leaflet `MapContainer` requires explicit height) with floating panels, a chat sidebar (CopilotKit), and a tab-switched ontology viewer — a layout incompatible with the standard panel model. |
| **PowerShell scripts** (`Setup/`, `Build/`, `Run/`, `Deploy/` folders) | Single `deploy-skynav.ps1` + npm scripts (`dev`, `build`, `test`, `lint`) | Follows the [FabricPRA deployment model](https://github.com/fredgis/FabricPRA) with a unified deploy script. Build is npm-native (Vite + tsc). Adding the 5-folder PS1 structure would duplicate what npm scripts already do without adding value. |
| **Design tokens** (`var(--spacingVerticalM, 12px)`) | Hardcoded spacing values (`padding: "12px 16px"`) | Known gap. Planned for a future theming pass when dark mode support is added (see README hardening checklist). Does not affect functionality or Fabric portal integration. |

### Production Readiness Confirmation

SkyNav Agent is **production-ready** as a `FERemote` Fabric workload. The 5 areas where it deviates from the Extensibility Toolkit's standard patterns are **deliberate architectural choices**, not oversights:

- The core integration contract is fully respected: Fabric discovers the workload via `WorkloadManifest.xml` (`<WorkloadManifestConfiguration SchemaVersion="2.0.0">`), loads the Frontend via iframe, `main.tsx` calls `bootstrap()` to complete the handshake, the worker handles lifecycle events, and authentication is dual-mode (`development` for demos, `production` for JWT via Entra JWKS).
- Security hardening exceeds the toolkit baseline: jose JWKS validation with audience guard, timing-safe webhook auth, Zod body validation, rate limiting, trust proxy, error sanitization, and centralized env key validation (15 hardening items, 12 implemented — see [README.md](./README.md)).
- The deviations exist because SkyNav is a **map-first, agent-powered dashboard** — a UX paradigm the toolkit's Item Editor pattern was not designed for. The standard pattern targets item-centric CRUD workflows (create a report, edit a lakehouse, configure a pipeline). SkyNav has no editable "item" — it visualizes live telemetry on a Leaflet map and exposes a conversational AI agent for fleet queries.

**Sources**: [Microsoft Fabric Extensibility Toolkit `.ai/context/fabric-workload.md`](https://github.com/microsoft/fabric-extensibility-toolkit/blob/main/.ai/context/fabric-workload.md), [FabricPRA reference implementation](https://github.com/fredgis/FabricPRA).
