# Data Contract: Telemetry Payload

**Feature**: 001-iot-telemetry-simulator  
**Date**: 2026-03-05  
**Consumers**: Eventhouse `balloon_telemetry` table, MCP server Zod schemas, React frontend TypeScript interfaces

## Overview

This contract defines the JSON schema for telemetry records emitted by the IoT simulator. Every record sent to Azure Event Hubs (or stdout in console mode) MUST conform to this schema. Downstream consumers (KQL ingestion, MCP tools, React dashboard) depend on exact field name and type alignment per Constitution Principle III.

## JSON Schema

```json
{
  "type": "object",
  "required": [
    "balloon_id", "timestamp", "latitude", "longitude",
    "altitude_m", "heading_deg", "speed_kmh",
    "wind_speed_kmh", "wind_direction_deg", "temperature_c",
    "propane_level_pct", "passenger_count", "flight_phase",
    "pilot_name"
  ],
  "properties": {
    "balloon_id": {
      "type": "string",
      "minLength": 1,
      "description": "Unique fleet identifier (e.g., 'B-001')"
    },
    "timestamp": {
      "type": "string",
      "format": "date-time",
      "description": "UTC telemetry capture time in ISO 8601 format"
    },
    "latitude": {
      "type": "number",
      "minimum": -90,
      "maximum": 90,
      "description": "GPS latitude in decimal degrees"
    },
    "longitude": {
      "type": "number",
      "minimum": -180,
      "maximum": 180,
      "description": "GPS longitude in decimal degrees"
    },
    "altitude_m": {
      "type": "number",
      "minimum": 0,
      "description": "Altitude in meters above sea level"
    },
    "heading_deg": {
      "type": "number",
      "minimum": 0,
      "exclusiveMaximum": 360,
      "description": "Compass heading in degrees"
    },
    "speed_kmh": {
      "type": "number",
      "minimum": 0,
      "description": "Ground speed in km/h"
    },
    "wind_speed_kmh": {
      "type": "number",
      "minimum": 0,
      "description": "Wind speed at current altitude in km/h"
    },
    "wind_direction_deg": {
      "type": "number",
      "minimum": 0,
      "exclusiveMaximum": 360,
      "description": "Wind direction at current altitude in degrees"
    },
    "temperature_c": {
      "type": "number",
      "description": "Ambient temperature in Celsius"
    },
    "propane_level_pct": {
      "type": "number",
      "minimum": 0,
      "maximum": 100,
      "description": "Remaining propane as percentage"
    },
    "passenger_count": {
      "type": "integer",
      "minimum": 0,
      "description": "Current number of passengers"
    },
    "flight_phase": {
      "type": "string",
      "enum": ["preflight", "ascending", "cruising", "descending", "landed"],
      "description": "Current flight lifecycle state"
    },
    "pilot_name": {
      "type": "string",
      "minLength": 1,
      "description": "Assigned pilot display name"
    }
  },
  "additionalProperties": false
}
```

## Example Record

```json
{
  "balloon_id": "B-001",
  "timestamp": "2026-03-05T08:30:15.000Z",
  "latitude": 47.413,
  "longitude": 0.985,
  "altitude_m": 425.3,
  "heading_deg": 127.5,
  "speed_kmh": 12.8,
  "wind_speed_kmh": 15.2,
  "wind_direction_deg": 230.0,
  "temperature_c": 14.5,
  "propane_level_pct": 72.1,
  "passenger_count": 4,
  "flight_phase": "cruising",
  "pilot_name": "Jean-Pierre Blanchard"
}
```

## Transport

| Channel | Format | Partition Key | Encoding |
|---------|--------|--------------|----------|
| Azure Event Hubs | JSON | `balloon_id` | UTF-8 |
| Console (stdout) | JSON (one record per line) | N/A | UTF-8 |

## Event Hubs Specifics

- **Batch sending**: Records are grouped into `EventDataBatch` per balloon.
- **Serialization**: `TelemetryPayload.model_dump_json()` → `EventData(body)`.
- **Partition key**: `balloon_id` ensures ordered per-balloon processing.
- **Emission interval**: Every 5 seconds per balloon.

## Cross-Layer Alignment

This contract is the source of truth. The following must stay in sync:

| Layer | Implementation | Sync Mechanism |
|-------|---------------|----------------|
| Python | `TelemetryPayload` (Pydantic v2 BaseModel) | Field names, types, constraints match this contract |
| KQL | `balloon_telemetry` table columns | Column names and types match JSON fields |
| TypeScript | Zod schema + TypeScript interface | Field names and Zod validators match this contract |
| Fabric IQ | Balloon entity telemetry properties | Property names match JSON fields |

**Change policy**: Any modification to this contract MUST be propagated to all four layers in the same pull request (Constitution Principle III).
