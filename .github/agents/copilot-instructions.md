# SkyNav Development Guidelines

Auto-generated from all feature plans. Last updated: 2026-03-05

## Active Technologies
- KQL (Activator rule conditions), Python 3.11+ (schema extension), TypeScript (Zod schema sync), JSON (Adaptive Card templates) + Microsoft Fabric RTI Activator/Reflex, Fabric IQ Ontology, Azure Event Hubs, Pydantic v2, Zod, Adaptive Cards SDK v1.4+ (003-activator-rules)
- Fabric Eventhouse (`balloon_telemetry`, `flight_alerts` tables), Fabric IQ ontology (6 entities) (003-activator-rules)
- KQL (Kusto Query Language) for Eventhouse; Azure CLI 2.x for infrastructure provisioning; Bash/PowerShell for automation scripts + Azure Event Hubs (Standard SKU), Microsoft Fabric Real-Time Intelligence (Eventhouse, Eventstream), Azure CLI (`az eventhubs`) (002-eventhouse-kql)
- Fabric Eventhouse (KQL database `skynav-db`) — columnar time-series store with hot/cold tiering (002-eventhouse-kql)
- KQL (Kusto Query Language) for rule conditions; Python 3.11+ for schema extension; TypeScript for Zod schema update + Microsoft Fabric RTI (Activator/Reflex), Fabric IQ ontology, Azure Event Hubs, Eventhouse (from spec 002) (003-activator-rules)
- Fabric Eventhouse (`balloon_telemetry` table), Fabric IQ ontology tables (read-only), Power BI streaming dataset (003-activator-rules)

- Python 3.11+ + Pydantic v2, pydantic-settings, azure-eventhub (async), PyYAML (001-iot-telemetry-simulator)

## Project Structure

```text
src/
tests/
```

## Commands

cd src; pytest; ruff check .

## Code Style

Python 3.11+: Follow standard conventions

## Recent Changes
- 003-activator-rules: Added KQL (Kusto Query Language) for rule conditions; Python 3.11+ for schema extension; TypeScript for Zod schema update + Microsoft Fabric RTI (Activator/Reflex), Fabric IQ ontology, Azure Event Hubs, Eventhouse (from spec 002)
- 002-eventhouse-kql: Added KQL (Kusto Query Language) for Eventhouse; Azure CLI 2.x for infrastructure provisioning; Bash/PowerShell for automation scripts + Azure Event Hubs (Standard SKU), Microsoft Fabric Real-Time Intelligence (Eventhouse, Eventstream), Azure CLI (`az eventhubs`)
- 003-activator-rules: Added KQL (Activator rule conditions), Python 3.11+ (schema extension), TypeScript (Zod schema sync), JSON (Adaptive Card templates) + Microsoft Fabric RTI Activator/Reflex, Fabric IQ Ontology, Azure Event Hubs, Pydantic v2, Zod, Adaptive Cards SDK v1.4+


<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
