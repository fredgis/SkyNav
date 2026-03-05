# SkyNav Fleet Management

Hot air balloon fleet management platform with real-time telemetry, geospatial intelligence, and conversational AI.

## Tech Stack

- **Python** — IoT telemetry simulator (Pydantic v2, azure-eventhub, pytest/hypothesis)
- **TypeScript** — MCP server with 8 geospatial tools (@modelcontextprotocol/sdk, Zod, Vitest/MSW)
- **KQL** — Eventhouse queries (balloon_telemetry, weather_observations, flight_alerts)
- **Microsoft Fabric** — IQ ontology (6 entities), Extensibility Kit workload
- **React** — Fleet dashboard (CopilotKit, react-leaflet, WebSocket telemetry)

## Architecture

| Layer | Flow |
|-------|------|
| IoT Simulator | Python → JSON → Azure Event Hubs → Eventhouse |
| MCP Server | TypeScript tools → OpenMeteo, NOAA, NOTAM, Nominatim, etc. |
| Data Platform | KQL queries + Fabric IQ ontology (Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow) |
| Frontend | React + CopilotKit → Leaflet map + conversational agent |

## Agents

- **SkyNav Coordinator** (`agents/coordinator.agent.md`) — Orchestrates feature development across all domains with spec-driven TDD
- **Python IoT Telemetry Simulator** (`agents/iot-telemetry.agent.md`) — Builds Python simulator with Pydantic schemas and Event Hubs integration
- **MCP Server & Fabric Data Platform** (`agents/mcp.agent.md`) — Builds MCP geospatial tools, KQL queries, and Fabric IQ ontology
- **React CopilotKit Frontend** (`agents/reactjs.agent.md`) — Builds React dashboard with CopilotKit agent and Leaflet maps

## Key Conventions

1. **Spec-first TDD** — Write spec-kit specifications before code, then red-green-refactor in every domain
2. **No hardcoded secrets** — Use environment variables (`SKYNAV_*` prefix) or Azure Key Vault for all credentials
3. **Data contract alignment** — Pydantic field names must match Eventhouse columns, Zod schemas, and TypeScript interfaces
4. **Co-located tests** — Test files live next to source files; pytest for Python, Vitest for TypeScript, React Testing Library for components
5. **Strict typing** — Python type hints (PEP 604), TypeScript strict mode with no `any`, Zod validation for all external data
