# 🎈 SkyNav

**Intelligent hot air balloon fleet management platform** — a hackathon project demonstrating the full Microsoft Fabric ecosystem: **Real-Time Intelligence**, **Fabric IQ (Ontology)**, and a **custom Workload** with an AI agent built on **CopilotKit** and **MCP tools**.

An aerial tourism company operates a fleet of IoT-equipped hot air balloons in the Vallée de la Loire. The SkyNav agent helps pilots and dispatch plan flights, monitor the fleet in real time, and ensure safety by cross-referencing internal telemetry with external weather and regulatory data.

```mermaid
graph TB
    subgraph SKY["☁️  &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; V A L L É E &nbsp; D E &nbsp; L A &nbsp; L O I R E &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;  ☁️"]
        direction LR
        B1["🎈<br/>L'Étoile de Loire<br/>Alt 450m · 8 pax<br/>GPS · Wind · Propane"]
        B2["🎈<br/>Le Vent d'Ouest<br/>Alt 380m · 6 pax<br/>⚠️ Wind 22km/h"]
        B3["🎈<br/>Le Soleil Royal<br/>Alt 120m · Descending<br/>Landing in 12min"]
    end

    subgraph EXTERNAL["🌍 External Data — MCP Tools"]
        direction LR
        W["🌤️ Weather<br/>Open-Meteo"]
        WI["🌬️ Wind Profile<br/>NOAA"]
        N["📡 NOTAM<br/>Aviation zones"]
        G["🗺️ Geocoding<br/>OSM"]
    end

    subgraph FABRIC["⬡ Microsoft Fabric Workspace"]
        direction TB
        subgraph RTI["⚡ Real-Time Intelligence"]
            direction LR
            ES["📥 Event Stream"]
            EH["🗄️ Eventhouse<br/>balloon_telemetry<br/>weather_observations<br/>flight_alerts"]
            DASH["📊 RT Dashboard<br/>Live map · Metrics"]
            ACT["🔔 Activator<br/>5 alert rules"]
        end

        subgraph IQ["🧠 Fabric IQ — Ontology"]
            direction LR
            ENT["🎈 Balloon &nbsp;→&nbsp; 👨‍✈️ Pilot &nbsp;→&nbsp; ✈️ Flight<br/>📍 Site &nbsp;→&nbsp; 🚫 RestrictedZone &nbsp;→&nbsp; 🌤️ WeatherWindow"]
        end

        subgraph WL["🛠️ SkyNav Workload"]
            direction LR
            AGENT["🤖 SkyNav Copilot<br/>CopilotKit + Azure OpenAI<br/>Plan flights · Monitor fleet<br/>Reroute · Analyze"]
        end
    end

    subgraph ACTIONS["⚡ Automated Actions"]
        direction LR
        TEAMS["📨 Teams<br/>Pilot alert"]
        PBI["📊 Power BI<br/>Visual alert"]
        REROUTE["🔄 Agent<br/>Rerouting"]
    end

    B1 & B2 & B3 -->|"telemetry<br/>every 5s"| ES
    ES --> EH
    EH --> DASH
    EH -->|"trigger<br/>conditions"| ACT
    ACT --> TEAMS & PBI & REROUTE
    REROUTE --> AGENT
    EH -->|"KQL"| AGENT
    ENT -->|"ontology<br/>queries"| AGENT
    W & WI & N & G -->|"MCP<br/>protocol"| AGENT

    style SKY fill:#e8f4fd,stroke:#87CEEB,stroke-width:2px,color:#333
    style FABRIC fill:#f5f0ff,stroke:#7B68EE,stroke-width:3px,color:#333
    style RTI fill:#fff3e0,stroke:#FF9800,stroke-width:2px,color:#333
    style IQ fill:#e8f5e9,stroke:#4CAF50,stroke-width:2px,color:#333
    style WL fill:#fce4ec,stroke:#E91E63,stroke-width:2px,color:#333
    style EXTERNAL fill:#fff8e1,stroke:#FFC107,stroke-width:2px,color:#333
    style ACTIONS fill:#ffebee,stroke:#f44336,stroke-width:2px,color:#333
    style B1 fill:#87CEEB,stroke:#4682B4,color:#000
    style B2 fill:#FFD700,stroke:#FF8C00,color:#000
    style B3 fill:#90EE90,stroke:#228B22,color:#000
    style AGENT fill:#E91E63,stroke:#880E4F,color:#fff
    style EH fill:#FF9800,stroke:#E65100,color:#fff
    style ENT fill:#4CAF50,stroke:#1B5E20,color:#fff
    style ACT fill:#f44336,stroke:#b71c1c,color:#fff
```

### 🎯 The Pipeline

> **Event** → **Insight** → **Action** in seconds

```mermaid
graph LR
    E["🎈 INGEST<br/>Balloon sensors<br/>→ Event Stream"]
    A["🔍 ANALYZE<br/>Eventhouse KQL<br/>detects anomaly"]
    V["📊 VISUALIZE<br/>RT Dashboard<br/>live fleet map"]
    R["🔔 ACT<br/>Activator triggers<br/>Teams + Agent"]
    O["🧠 ENRICH<br/>Fabric IQ adds<br/>business context"]

    E -->|"< 2s"| A
    A -->|"< 1s"| V
    A -->|"rules"| R
    O -.->|"ontology"| A
    O -.->|"ontology"| V
    O -.->|"ontology"| R

    style E fill:#2196F3,stroke:#0D47A1,color:#fff
    style A fill:#FF9800,stroke:#E65100,color:#fff
    style V fill:#4CAF50,stroke:#1B5E20,color:#fff
    style R fill:#f44336,stroke:#b71c1c,color:#fff
    style O fill:#9C27B0,stroke:#4A148C,color:#fff
```

## 🚀 Deployment

The Fabric Workload is developed on branch **`006-SkyNav-Agent`**.

| Guide | Description |
|-------|-------------|
| [**Deployment Guide (Manual)**](specs/006-skynav-agent/README.md) | Step-by-step deployment: Azure resources, Entra ID, NuGet package, frontend & backend |
| [**Deployment Guide (PowerShell)**](specs/006-skynav-agent/deployment_via_pshell.md) | Automated 30-minute deployment via `deploy-skynav.ps1` |
| [**MCP Servers**](src/mcp-servers/README.md) | Architecture & development of the 3 MCP servers (data, ontology, wind) |

> **Authentication:** The backend runs in `NODE_ENV=development` (auth bypassed) for demos. See [Authentication Flow](specs/006-skynav-agent/README.md#authentication-flow) for production JWT setup.

## 📄 Documentation

| Document | Description |
|---|---|
| [**plan.md**](plan.md) | Full project plan — architecture, RTI pipeline, Fabric IQ ontology, agent design, 4 demo scenarios, compete deck, benchmarks, field assets |
| [**toolchain-plan.md**](toolchain-plan.md) | How **Agent Forge**, **Spec-Kit**, and **Squad** work together to build the project |
| [**feature-squads-plan.md**](feature-squads-plan.md) | Feature breakdown into 5 parallel squads with dedicated agents and contracts-based parallelism |
| [**Workload Spec**](specs/006-skynav-agent/spec.md) | Technical specification — Fabric workload architecture, contracts, data model |
| [**Architecture**](specs/006-skynav-agent/architecture.md) | Component diagram, data flows, MCP tool inventory |
