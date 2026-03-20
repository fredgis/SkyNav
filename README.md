# 🎈 SkyNav

SkyNav is a Microsoft Fabric workload for hot air balloon fleet operations. It brings together a real-time fleet map, an ontology viewer, and a conversational operations agent inside a single Fabric experience.

The scenario is a Loire Valley balloon operator that needs to monitor telemetry, understand operational relationships between balloons, pilots and flights, and ask natural-language questions about the fleet.

## What is currently implemented

- A Fabric workload frontend built with React, Fluent UI, and Leaflet
- A backend API for chat, telemetry, ontology, health checks, and webhook handling
- A headless agent sidebar powered by `SkyNavAgent`
- A `gpt-5.2` deployment hosted in **Microsoft AI Foundry** and consumed through the Azure OpenAI-compatible endpoint
- KQL-backed fleet and weather queries against Microsoft Fabric Eventhouse
- An ontology viewer built from the deployed Fabric ontology definition

`/api/copilotkit` and the repository MCP servers still exist for compatibility and future evolution, but the current primary user-facing chat path is the custom `AgentSidebar.tsx` posting directly to `/api/chat`.

## Architecture at a glance

```mermaid
graph TB
    subgraph Fabric["Microsoft Fabric"]
        Portal["Fabric Portal"]
        Eventhouse["KQL Eventhouse"]
        Ontology["Fabric IQ Ontology"]
        Activator["Fabric Activator"]
    end

    subgraph Azure["Azure"]
        SWA["Static Web App<br/>Frontend"]
        API["App Service<br/>Backend + SkyNavAgent"]
        Foundry["Microsoft AI Foundry<br/>GPT-5.2 deployment"]
    end

    Portal -->|iframe| SWA
    SWA -->|/api/chat, /api/telemetry, /api/ontology| API
    API -->|KQL queries| Eventhouse
    API -->|getDefinition flow| Ontology
    API -->|chat completions + tool loop| Foundry
    Activator -->|webhook| API
```

## Current runtime flows

### 1. Conversational agent

The active chat loop is:

`AgentSidebar.tsx` -> `POST /api/chat` -> `SkyNavAgent` -> `gpt-5.2` in Microsoft AI Foundry -> backend tools -> response rendered in the sidebar

The backend tool loop currently focuses on:

- `get_fleet_status`
- `get_balloon_detail`
- `get_active_alerts`
- `get_weather`
- `geocode_location`

### 2. Ontology viewer

The ontology tab does not depend on undocumented entity endpoints. The backend:

1. acquires a backend token with Managed Identity
2. calls `POST /ontologies/{id}/getDefinition`
3. polls the long-running operation
4. decodes the returned definition parts
5. normalizes entities and relationships for the frontend graph

### 3. Fleet map

The map is backed by KQL telemetry and trajectory queries. The current frontend behavior is optimized to reduce UI contention:

- telemetry polling runs every 5 seconds only while the map tab is active
- returning to the map triggers an immediate refresh
- full fleet payloads are no longer mirrored into co-agent state every 5 seconds
- the agent sidebar is decoupled from the large fleet context to reduce unnecessary rerenders

## Key capabilities

| Area | What it does now |
|---|---|
| Fleet map | Shows live balloon positions, selection, trajectories, and operational context |
| Balloon detail | Displays detailed telemetry and per-balloon drill-down from the map |
| Ontology viewer | Displays ontology entities, properties, and relationships as a graph |
| Agent sidebar | Answers fleet and weather questions, focuses the map, and summarizes operational state |
| Security | Uses Entra JWT validation, Managed Identity, rate limiting, and sanitized backend errors |

## Repository layout

| Path | Purpose |
|---|---|
| `src/Workload/Frontend` | React workload UI: map, ontology, agent sidebar, Fabric bootstrap |
| `src/Workload/Backend` | Express API: chat, telemetry, ontology proxy, auth, health, webhooks |
| `src/mcp-servers` | MCP servers kept in the repo as adjacent capabilities and future integration points |
| `specs/006-skynav-agent` | Workload specification, architecture, deployment documentation, contracts |
| `docs` | Supporting documentation and integration notes |

## Deployment and authentication

The current Fabric workload implementation is developed on branch `006-SkyNav-Agent`.

- Frontend hosting: **Azure Static Web App**
- Backend hosting: **Azure App Service**
- Model hosting: **Microsoft AI Foundry**, using a `gpt-5.2` deployment exposed through the Azure OpenAI-compatible endpoint
- User authentication: Fabric workload token validated by the backend through Entra JWKS
- Backend access to Fabric and model resources: **Managed Identity**
- Production path: no client secrets required for the main runtime

## Documentation

| Document | Description |
|---|---|
| [**Global project plan**](plan.md) | Broader project plan across simulator, data platform, and workload |
| [**Toolchain plan**](toolchain-plan.md) | How Agent Forge, Spec-Kit, and Squad are used across the project |
| [**Feature squads plan**](feature-squads-plan.md) | Breakdown of the work into feature squads and contracts-based parallelism |
| [**Workload deployment guide**](specs/006-skynav-agent/README.md) | Manual deployment flow for Azure resources, Entra ID, workload packaging, frontend and backend |
| [**Workload architecture**](specs/006-skynav-agent/architecture.md) | Detailed runtime architecture, data flows, security model, and deployment diagrams |
| [**Workload specification**](specs/006-skynav-agent/spec.md) | Functional and technical specification for the Fabric workload |
| [**Deployment via PowerShell**](specs/006-skynav-agent/deployment_via_pshell.md) | Automated deployment path with `deploy-skynav.ps1` |
| [**MCP servers README**](src/mcp-servers/README.md) | Repository MCP server architecture and development notes |

## Notes

- The KQL Eventhouse and Fabric ontology are existing Fabric workspace resources consumed by the workload
- The current headless sidebar is the main production chat UX; CopilotKit runtime remains available for compatibility and future streaming scenarios
- The root README is intentionally concise; use the workload architecture document for the full technical breakdown
