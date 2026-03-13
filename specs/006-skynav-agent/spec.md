# 🎈 Spec 006 — SkyNav Agent (Fabric Workload)

**Feature**: 006-skynav-agent
**Branch**: `006-SkyNav-Agent`
**Squad**: Squad Agent (Zephyr, Cumulus, Tornade, Mistral)
**Domain**: `skynav.fredgis.com`

## Summary

Microsoft Fabric workload integrating:
1. **Interactive fleet map** — real-time balloon positions from KQL Eventhouse with weather overlays (wind particles, radar, temperature heatmap)
2. **Conversational AI agent** — CopilotKit sidebar with AG-UI + Copilot SDK, all tools via 3 MCP servers
3. **Ontology viewer** — interactive force-directed graph of Fabric IQ entities read dynamically via API
4. **Fabric package** — Extensibility Toolkit workload deployed to `skynav.fredgis.com`

## All-MCP Architecture

```
User ↔ CopilotKit Sidebar ↔ AG-UI (SSE) ↔ Copilot SDK
                                               │
                                    ┌──────────┼──────────┐
                                    ▼          ▼          ▼
                             skynav-data   skynav-ontology  open-meteo
                               (MCP)         (MCP)          (MCP)
                                 │             │              │
                                 ▼             ▼              ▼
                             Eventhouse    Fabric IQ     Open-Meteo API
                               (KQL)       (REST)       + RainViewer
```

All agent tool calls go through MCP servers — zero custom tools in Copilot SDK.

## References

| Document | Location |
|----------|----------|
| SkyNav master plan | `plan.md` (repo root) |
| Agent pattern | `fredgis/foot-agui-sample` (AG-UI + Copilot SDK + MCP) |
| Workload pattern | `fredgis/FabricPRA` (Frontend/Backend/Manifest + NuGet) |
| Telemetry contract | `specs/001-iot-telemetry-simulator/contracts/telemetry-payload.md` |
| Feature squads | `feature-squads-plan.md` |
| Ontology model | `plan.md` → Section "Fabric IQ — Hot Air Balloon Domain Ontology" |

## Status

🚧 Development plan created — awaiting implementation by Squad Agent.
