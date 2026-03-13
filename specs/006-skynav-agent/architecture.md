# SkyNav Agent — Architecture

## Overview

SkyNav Agent is a Microsoft Fabric workload that embeds an interactive balloon fleet map, a conversational AI agent, and an ontology viewer inside the Fabric portal. The frontend runs in a Fabric iframe at `skynav.fredgis.com`. The backend serves the AG-UI event stream and proxies requests to external data sources. All AI tool calls go through 4 MCP servers — the Copilot SDK has zero custom tools.

The KQL Eventhouse and Fabric IQ ontology are **pre-existing resources** provided by the Fabric workspace. This workload only reads from them.

---

## System Architecture

```mermaid
graph TB
    subgraph Fabric["Microsoft Fabric Portal"]
        FabricIframe["Fabric iframe"]
    end

    subgraph Frontend["Frontend — skynav.fredgis.com"]
        UI["index.ui.tsx"]
        Worker["index.worker.ts"]
        
        subgraph ReactApp["React 18 + Fluent UI"]
            App["App.tsx"]
            MapTab["Map View"]
            OntoTab["Ontology View"]
            Sidebar["AgentSidebar"]
        end

        subgraph MapComponents["Map Components"]
            FleetMap["FleetMap.tsx<br/>(Leaflet + OSM)"]
            BalloonMarker["BalloonMarker.tsx<br/>(SVG icons × 4 states)"]
            FlightPath["FlightPath.tsx"]
            FlightProjection["FlightProjection.tsx"]
            LandingSite["LandingSiteMarker.tsx"]
        end

        subgraph WeatherLayers["Weather Overlays"]
            WindLayer["WindLayer.tsx<br/>(Canvas 2000 particles)"]
            Radar["RadarOverlay.tsx<br/>(RainViewer tiles)"]
            TempHeat["TemperatureHeatmap.tsx"]
            Clouds["CloudCoverOverlay.tsx"]
        end

        subgraph OntologyComponents["Ontology Viewer"]
            OntologyGraph["OntologyGraph.tsx<br/>(d3-force SVG)"]
            OntologyDetail["OntologyDetail.tsx"]
            OntologySearch["OntologySearch.tsx"]
        end

        subgraph AgentUI["Agent Integration"]
            GenerativeUI["GenerativeUI.tsx<br/>(4 card types)"]
            FleetState["useFleetState.ts<br/>(useCoAgent)"]
            ChatSuggestions["useChatSuggestions.ts"]
        end

        CopilotSDKAgent["copilot-sdk-agent.ts<br/>(AbstractAgent → AG-UI)"]
    end

    subgraph Backend["Backend — :5002"]
        Express["Express"]
        
        subgraph Routes["Routes"]
            CopilotKit["/api/copilotkit<br/>(SSE stream)"]
            Telemetry["/api/telemetry"]
            Webhook["/api/webhook/activator"]
            OntologyProxy["/api/ontology"]
            Health["/health"]
        end
        
        FabricAuth["fabric-auth.ts<br/>(JWT middleware)"]
    end

    subgraph MCP["MCP Servers (stdio)"]
        DataMCP["skynav-data-mcp<br/>7 tools"]
        OntologyMCP["skynav-ontology-mcp<br/>5 tools"]
        WindMCP["skynav-wind-mcp<br/>3 tools"]
        MeteoMCP["open-meteo-mcp<br/>5 tools"]
    end

    subgraph External["External Data Sources"]
        Eventhouse["KQL Eventhouse<br/>(balloon_telemetry)"]
        FabricIQ["Fabric IQ API<br/>(6 entity ontology)"]
        OpenMeteo["Open-Meteo API<br/>(weather + pressure levels)"]
        RainViewer["RainViewer API<br/>(radar tiles)"]
        Nominatim["Nominatim<br/>(geocoding)"]
        SunriseSunset["sunrise-sunset.org"]
        NOTAM["SIA/ICAO<br/>(NOTAMs)"]
    end

    subgraph Activator["Fabric Activator"]
        Rules["Alert Rules<br/>(wind > 25 km/h, propane < 20%)"]
    end

    FabricIframe --> UI
    UI --> ReactApp
    Worker -.->|Fabric SDK| FabricIframe

    App --> MapTab
    App --> OntoTab
    App --> Sidebar

    MapTab --> FleetMap
    FleetMap --> BalloonMarker
    FleetMap --> FlightPath
    FleetMap --> FlightProjection
    FleetMap --> LandingSite
    FleetMap --> WindLayer
    FleetMap --> Radar
    FleetMap --> TempHeat
    FleetMap --> Clouds

    OntoTab --> OntologyGraph
    OntologyGraph --> OntologyDetail
    OntologyGraph --> OntologySearch

    Sidebar --> GenerativeUI
    Sidebar --> FleetState
    Sidebar --> ChatSuggestions

    Sidebar -->|AG-UI SSE| CopilotKit
    CopilotKit --> CopilotSDKAgent
    CopilotSDKAgent -->|stdio| DataMCP
    CopilotSDKAgent -->|stdio| OntologyMCP
    CopilotSDKAgent -->|stdio| WindMCP
    CopilotSDKAgent -->|stdio| MeteoMCP

    FabricAuth --> Routes

    DataMCP -->|KQL| Eventhouse
    DataMCP -->|HTTP| NOTAM
    OntologyMCP -->|REST| FabricIQ
    WindMCP -->|HTTP| OpenMeteo
    MeteoMCP -->|HTTP| OpenMeteo
    MeteoMCP -->|HTTP| Nominatim
    MeteoMCP -->|HTTP| SunriseSunset
    Radar -->|tiles| RainViewer

    OntologyProxy -->|REST| FabricIQ
    Telemetry -->|KQL| Eventhouse

    Rules -->|POST /api/webhook/activator| Webhook
```

---

## Data Flow

```mermaid
sequenceDiagram
    participant User
    participant React as React Frontend
    participant Backend as Express Backend
    participant Agent as Copilot SDK Agent
    participant MCP as MCP Servers
    participant KQL as Eventhouse (KQL)
    participant IQ as Fabric IQ
    participant Wind as Open-Meteo

    Note over User,Wind: Scenario 1 — Flight Planning

    User->>React: "6 passengers from Chenonceau tomorrow"
    React->>Backend: POST /api/copilotkit (SSE)
    Backend->>Agent: run(message)
    
    Agent->>MCP: geocode_location("Chenonceau")
    MCP-->>Agent: {lat: 47.33, lon: 1.07}
    
    Agent->>MCP: get_sunrise_sunset(47.33, 1.07)
    MCP-->>Agent: {dawn: "06:45", dusk: "19:12"}
    
    Agent->>MCP: get_wind_at_altitude(47.33, 1.07)
    MCP->>Wind: pressure-level API
    Wind-->>MCP: wind profiles
    MCP-->>Agent: [{200m: 6km/h NE}, {500m: 12km/h NE}]
    
    Agent->>MCP: get_forecast(47.33, 1.07)
    MCP-->>Agent: {temp: 14°C, clouds: 15%, precip: 0mm}
    
    Agent->>MCP: search_ontology("capacity >= 6")
    MCP->>IQ: GET /ontologies/SkyNav_Fleet_Ontology/entities
    IQ-->>MCP: matching balloons + pilots
    MCP-->>Agent: [{B-003: "L'Étoile de Loire", 8 seats}]
    
    Agent->>MCP: get_notams(bbox, altitude)
    MCP-->>Agent: {notams: []}
    
    Agent->>MCP: plan_flight(params)
    MCP->>KQL: composite query
    KQL-->>MCP: flight plan data
    MCP-->>Agent: {score: 82/100, balloon: B-003, pilot: Marie}
    
    Agent-->>Backend: AG-UI events (STATE_DELTA + text)
    Backend-->>React: SSE stream
    React->>React: Map centers on Chenonceau, FlightPlanCard renders
    React-->>User: "Score 82/100 ✅ Takeoff 07:30 with L'Étoile de Loire"
```

```mermaid
sequenceDiagram
    participant Activator as Fabric Activator
    participant Backend as Express Backend
    participant Agent as Copilot SDK Agent
    participant MCP as MCP Servers
    participant React as React Frontend

    Note over Activator,React: Scenario 3 — Activator-Triggered Rerouting

    Activator->>Backend: POST /api/webhook/activator<br/>{balloon_id: "B-003", wind: 28km/h}
    Backend->>Agent: dispatch alert to session
    
    Agent->>MCP: get_balloon_detail("B-003")
    MCP-->>Agent: {alt: 520m, lat: 47.2, lon: 1.1}
    
    Agent->>MCP: get_wind_at_altitude(47.2, 1.1)
    MCP-->>Agent: [{300m: 12km/h E}, {500m: 22km/h NE}]
    
    Agent->>MCP: recommend_landing_site(47.2, 1.1, 300, 12)
    MCP-->>Agent: [{Montlouis, 8km, 15min, PRIMARY}]
    
    Agent->>MCP: check_restricted_zones(route, 300m)
    MCP-->>Agent: {status: "CLEAR"}
    
    Agent-->>React: STATE_DELTA (selectedBalloon, mapCenter)
    Agent-->>React: AlertCard + projected descent path
    React->>React: Balloon B-003 flashes red, descent path shown
    React-->>React: "Accept Recommendation" button
```

---

## MCP Tool Inventory

```mermaid
graph LR
    subgraph skynav-data["skynav-data-mcp (7 tools)"]
        D1["get_fleet_status"]
        D2["get_balloon_detail"]
        D3["get_flight_history"]
        D4["get_active_alerts"]
        D5["recommend_landing_site"]
        D6["plan_flight"]
        D7["get_notams"]
    end

    subgraph skynav-ontology["skynav-ontology-mcp (5 tools)"]
        O1["get_entities"]
        O2["get_entity_detail"]
        O3["get_relationships"]
        O4["search_ontology"]
        O5["check_restricted_zones"]
    end

    subgraph skynav-wind["skynav-wind-mcp (3 tools)"]
        W1["get_wind_grid"]
        W2["get_wind_at_altitude"]
        W3["get_wind_forecast"]
    end

    subgraph open-meteo["open-meteo-mcp (5 tools)"]
        M1["get_weather"]
        M2["get_forecast"]
        M3["get_air_quality"]
        M4["geocode_location"]
        M5["get_sunrise_sunset"]
    end

    KQL[(KQL Eventhouse)]
    IQ[(Fabric IQ)]
    OM[(Open-Meteo API)]
    NOM[(Nominatim)]

    D1 & D2 & D3 & D4 & D5 & D6 --> KQL
    D7 --> NOTAM[(SIA/ICAO)]
    O1 & O2 & O3 & O4 & O5 --> IQ
    W1 & W2 & W3 --> OM
    M1 & M2 & M3 --> OM
    M4 --> NOM
    M5 --> SS[(sunrise-sunset.org)]
```

---

## Deployment Architecture

```mermaid
graph TB
    subgraph Azure["Azure"]
        SWA["Azure Static Web App<br/>skynav.fredgis.com<br/>(Frontend dist/)"]
        AppSvc["Azure App Service<br/>skynav-backend.azurewebsites.net<br/>(Backend + 3 MCP servers)"]
    end

    subgraph Fabric["Microsoft Fabric"]
        Portal["Fabric Portal"]
        EH["Eventhouse<br/>skynav_telemetry"]
        IQ["Fabric IQ<br/>SkyNav_Fleet_Ontology"]
        Act["Activator<br/>(alert rules)"]
        Admin["Admin Portal<br/>(NuGet upload)"]
    end

    subgraph EntraID["Entra ID"]
        AAD["AAD App Registration<br/>SKYNAV_AAD_CLIENT_ID"]
    end

    NuGet["Org.SkyNavAgent.nupkg"]

    Portal -->|iframe| SWA
    SWA -->|/api/*| AppSvc
    AppSvc -->|KQL| EH
    AppSvc -->|REST| IQ
    Act -->|webhook| AppSvc
    NuGet -->|upload| Admin
    AAD -->|auth| SWA
    AAD -->|auth| AppSvc
```

### Environment Variables

| Variable | Source | Used By |
|----------|--------|---------|
| `SKYNAV_EVENTHOUSE_CLUSTER_URL` | Fabric workspace | skynav-data-mcp, Backend /api/telemetry |
| `SKYNAV_EVENTHOUSE_DATABASE` | Fabric workspace | skynav-data-mcp, Backend /api/telemetry |
| `SKYNAV_ONTOLOGY_API_URL` | Fabric workspace | skynav-ontology-mcp, Backend /api/ontology |
| `SKYNAV_ONTOLOGY_NAME` | Fabric workspace | skynav-ontology-mcp, Backend /api/ontology |
| `SKYNAV_AAD_CLIENT_ID` | Entra ID | Frontend auth, Backend JWT validation |
| `SKYNAV_AAD_TENANT_ID` | Entra ID | Backend JWT validation |
| `SKYNAV_DOMAIN` | DNS | Fabric Manifest, Static Web App |
| `PORT` | Infra | Backend Express (default: 5002) |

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
        string balloon_id PK
        string name
        string model
        float envelope_volume_m3
        int max_passengers
        string status
    }

    Pilot {
        string pilot_id PK
        string name
        string license_number
        float total_flight_hours
        string status
    }

    Flight {
        string flight_id PK
        date planned_date
        int passenger_count
        string status
        json route_geojson
    }

    Site {
        string site_id PK
        string name
        string type
        float latitude
        float longitude
        int max_balloons
    }

    RestrictedZone {
        string zone_id PK
        string name
        string zone_type
        json geometry_geojson
        float floor_m
        float ceiling_m
    }

    WeatherWindow {
        string window_id PK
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

    state "Agent → UI" as AgentToUI {
        state "get_balloon_detail result" as T1
        state "STATE_DELTA: selectedBalloonId + mapCenter" as T2
        T1 --> T2: map zooms to balloon
    }

    state "UI → Agent" as UIToAgent {
        state "User clicks balloon marker" as U1
        state "useCoAgent updates selectedBalloonId" as U2
        U1 --> U2: agent sees selection
    }
```

The `useCoAgent<SkyNavAgentState>` hook synchronizes state between the AI agent and the React frontend. When the agent calls `get_balloon_detail`, a `STATE_DELTA` event updates `selectedBalloonId` and `mapCenter` — the map pans automatically. When the user clicks a balloon on the map, the state update flows back to the agent context.
