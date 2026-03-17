# Backend API Contract

**Service**: SkyNav Backend  
**Base URL**: `https://skynav.fredgis.com/api` (production) | `http://localhost:5002` (development)  
**Purpose**: HTTP API for AG-UI SSE, telemetry proxy, webhook receiver, and ontology proxy

---

## Route 1: `POST /api/copilotkit`

**Description**: AG-UI Server-Sent Events (SSE) endpoint for streaming conversational agent responses.

### Request Schema

```typescript
{
  message: string;        // User message text
  threadId?: string;      // Optional thread ID (for multi-turn conversations)
  state?: SkyNavAgentState; // Optional current UI state
}
```

### Request Example

```json
{
  "message": "Show me the status of balloon B-001",
  "threadId": "thread_abc123",
  "state": {
    "selectedBalloonId": null,
    "fleetData": [],
    "activeAlerts": [],
    "mapCenter": null,
    "mapZoom": null,
    "weatherLayers": {
      "radar": false,
      "wind": false,
      "temperature": false,
      "clouds": false
    },
    "activeTab": "map"
  }
}
```

### Response Headers

```
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive
```

### Response Stream (SSE Format)

```
data: {"type":"RUN_START","runId":"run_xyz789","timestamp":1718442137000,"rawEvent":{...}}

data: {"type":"TOOL_CALL_START","toolName":"get_balloon_detail","toolCallId":"call_1","timestamp":1718442138000,"rawEvent":{...}}

data: {"type":"TOOL_CALL_RESULT","toolCallId":"call_1","result":{...},"timestamp":1718442139000,"rawEvent":{...}}

data: {"type":"TEXT_DELTA","delta":"Balloon B-001 is currently cruising at 487 meters altitude near Amboise. ","timestamp":1718442140000,"rawEvent":{...}}

data: {"type":"STATE_UPDATE","delta":{"selectedBalloonId":"B-001","mapCenter":{"lat":47.4123,"lng":0.9876},"mapZoom":14},"timestamp":1718442141000,"rawEvent":{...}}

data: {"type":"RUN_COMPLETE","timestamp":1718442142000,"rawEvent":{...}}
```

### Error Response (Non-SSE)

```json
{
  "error": "Missing or invalid 'message' field"
}
```
**Status**: 400 Bad Request

### SSE Error Event

```
data: {"type":"RUN_ERROR","message":"MCP server connection failed","timestamp":1718442143000,"rawEvent":{}}
```

---

## Route 2: `GET /api/telemetry/fleet`

**Description**: Get latest telemetry for all balloons (proxy to Eventhouse KQL).

### Request

```
GET /api/telemetry/fleet
```

### Response Schema

```typescript
{
  balloons: BalloonTelemetry[];
}
```

### Response Example

```json
{
  "balloons": [
    {
      "balloon_id": "B-001",
      "timestamp": "2024-06-15T08:42:17Z",
      "latitude": 47.4123,
      "longitude": 0.9876,
      "altitude_m": 487.5,
      "heading_deg": 225,
      "speed_kmh": 12.3,
      "wind_speed_kmh": 15.8,
      "wind_direction_deg": 225,
      "temperature_c": 65.2,
      "propane_level_pct": 73.5,
      "passenger_count": 4,
      "flight_phase": "cruising",
      "pilot_name": "Marie Dubois"
    },
    {
      "balloon_id": "B-002",
      "timestamp": "2024-06-15T08:42:19Z",
      "latitude": 47.3987,
      "longitude": 1.0234,
      "altitude_m": 0.0,
      "heading_deg": 0,
      "speed_kmh": 0.0,
      "wind_speed_kmh": 8.7,
      "wind_direction_deg": 180,
      "temperature_c": 22.1,
      "propane_level_pct": 100.0,
      "passenger_count": 0,
      "flight_phase": "landed",
      "pilot_name": ""
    }
  ]
}
```

### Error Response

```json
{
  "error": "KQL client not yet implemented"
}
```
**Status**: 501 Not Implemented (placeholder route)

---

## Route 3: `GET /api/telemetry/balloon/:balloonId`

**Description**: Get detailed telemetry history for a specific balloon.

### Request

```
GET /api/telemetry/balloon/B-001
```

### Response Schema

```typescript
{
  records: BalloonTelemetry[];
}
```

### Response Example

```json
{
  "records": [
    {
      "balloon_id": "B-001",
      "timestamp": "2024-06-15T08:42:17Z",
      "latitude": 47.4123,
      "longitude": 0.9876,
      "altitude_m": 487.5,
      "heading_deg": 225,
      "speed_kmh": 12.3,
      "wind_speed_kmh": 12.3,
      "wind_direction_deg": 225,
      "temperature_c": 15.2,
      "propane_level_pct": 73.5,
      "passenger_count": 4,
      "flight_phase": "cruising",
      "pilot_name": "Marie Dubois"
    },
    {
      "balloon_id": "B-001",
      "timestamp": "2024-06-15T08:42:07Z",
      "latitude": 47.4121,
      "longitude": 0.9874,
      "altitude_m": 485.0,
      "heading_deg": 224,
      "speed_kmh": 12.1,
      "wind_speed_kmh": 12.1,
      "wind_direction_deg": 224,
      "temperature_c": 15.0,
      "propane_level_pct": 73.6,
      "passenger_count": 4,
      "flight_phase": "cruising",
      "pilot_name": "Marie Dubois"
    }
  ]
}
```

### Error Response

```json
{
  "error": "Failed to fetch balloon telemetry",
  "message": "Kusto query failed: HTTP 403 — ..."
}
```
**Status**: 200 OK (success) or 500 Internal Server Error (KQL failure)

---

## Route 4: `POST /api/webhook/activator`

**Description**: Webhook receiver for Fabric Activator alerts (auto-rerouting scenario).

### Request Schema

```typescript
{
  balloon_id: string;
  rule_name: string;
  severity: "info" | "warning" | "critical";
  payload: Record<string, unknown>;
}
```

### Request Example

```json
{
  "balloon_id": "B-001",
  "rule_name": "low_fuel",
  "severity": "warning",
  "payload": {
    "fuel_level_pct": 28.5,
    "estimated_flight_time_minutes": 12
  }
}
```

### Response Schema

```typescript
{
  status: "received";
  balloon_id: string;
  rule_name: string;
  severity: string;
  timestamp: string;
}
```

### Response Example

```json
{
  "status": "received",
  "balloon_id": "B-001",
  "rule_name": "low_fuel",
  "severity": "warning",
  "timestamp": "2024-06-15T08:40:23Z"
}
```

**Status**: 200 OK

**Side effects**:
1. Alert is logged to console
2. Future: alert is dispatched to connected AG-UI SSE sessions via push event

---

## Route 5: `GET /api/ontology/entities`

**Description**: List all entities from Fabric IQ ontology, optionally filtered by type.

### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `type` | string | No | Entity type filter (Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow) |

### Request Example

```
GET /api/ontology/entities?type=Balloon
```

### Response Schema

```typescript
{
  entities: OntologyEntity[];
}
```

### Response Example

```json
{
  "entities": [
    {
      "entity_type": "Balloon",
      "id": "B-001",
      "properties": {
        "balloon_id": "B-001",
        "registration": "F-HBAL",
        "envelope_volume_m3": 3200,
        "max_payload_kg": 600,
        "color_scheme": "Red and Gold"
      },
      "relationships": {
        "certified_pilots": ["P-101", "P-102"],
        "recent_flights": ["FL-2024-001", "FL-2024-002"]
      }
    },
    {
      "entity_type": "Balloon",
      "id": "B-002",
      "properties": {
        "balloon_id": "B-002",
        "registration": "F-HSKY",
        "envelope_volume_m3": 2800,
        "max_payload_kg": 500,
        "color_scheme": "Blue and White"
      },
      "relationships": {
        "certified_pilots": ["P-101", "P-103"],
        "recent_flights": ["FL-2024-003"]
      }
    }
  ]
}
```

### Error Response

```json
{
  "error": "Failed to fetch entities",
  "message": "Fabric IQ API returned 403 Forbidden"
}
```
**Status**: 403 Forbidden (or original status from Fabric API)

### Authentication

Requires Fabric auth token via `fabricAuthMiddleware`. Token is extracted from request context and forwarded to Fabric IQ API:

```
Authorization: Bearer {token}
```

---

## Route 6: `GET /api/ontology/entities/:entityType/:entityId`

**Description**: Get full details for a specific entity.

### Request Example

```
GET /api/ontology/entities/Pilot/P-101
```

### Response Schema

```typescript
{
  entity: OntologyEntity;
}
```

### Response Example

```json
{
  "entity": {
    "entity_type": "Pilot",
    "id": "P-101",
    "properties": {
      "pilot_id": "P-101",
      "name": "Marie Dubois",
      "license_number": "FR-BAL-12345",
      "certifications": ["Commercial Balloon Pilot", "Hot Air Balloon Instructor"],
      "total_flight_hours": 1247
    },
    "relationships": {
      "certified_balloons": ["B-001", "B-002", "B-003"],
      "recent_flights": ["FL-2024-001", "FL-2024-003"],
      "preferred_sites": ["S-001", "S-003"]
    }
  }
}
```

### Error Response

```json
{
  "error": "Failed to fetch entity",
  "message": "Entity not found"
}
```
**Status**: 404 Not Found

---

## Route 7: `GET /api/ontology/relationships`

**Description**: Get all relationships between entity types.

### Request Example

```
GET /api/ontology/relationships
```

### Response Schema

```typescript
{
  relationships: OntologyRelationship[];
}
```

### Response Example

```json
{
  "relationships": [
    {
      "source_type": "Balloon",
      "target_type": "Pilot",
      "relation_type": "many_to_many",
      "relation_name": "certified_pilots"
    },
    {
      "source_type": "Flight",
      "target_type": "Balloon",
      "relation_type": "one_to_many",
      "relation_name": "balloon"
    },
    {
      "source_type": "Flight",
      "target_type": "Pilot",
      "relation_type": "one_to_many",
      "relation_name": "pilot"
    }
  ]
}
```

---

## Route 8: `GET /api/ontology/search`

**Description**: Full-text search across ontology entities.

### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `q` | string | Yes | Search query text |

### Request Example

```
GET /api/ontology/search?q=Marie
```

### Response Schema

```typescript
{
  results: OntologyEntity[];
}
```

### Response Example

```json
{
  "results": [
    {
      "entity_type": "Pilot",
      "id": "P-101",
      "properties": {
        "pilot_id": "P-101",
        "name": "Marie Dubois",
        "license_number": "FR-BAL-12345"
      },
      "relationships": {
        "certified_balloons": ["B-001", "B-002", "B-003"]
      }
    }
  ]
}
```

### Error Response

```json
{
  "error": "Bad request",
  "message": "Missing query parameter 'q'"
}
```
**Status**: 400 Bad Request

---

## Route 9: `GET /health`

**Description**: Health check endpoint for monitoring and load balancers.

### Request

```
GET /health
```

### Response Schema

```typescript
{
  status: "healthy";
  service: "skynav-backend";
  timestamp: string; // ISO 8601
}
```

### Response Example

```json
{
  "status": "healthy",
  "service": "skynav-backend",
  "timestamp": "2024-06-15T08:42:17Z"
}
```

**Status**: 200 OK

---

## CORS Configuration

All routes support CORS with permissive settings (development):

```typescript
app.use(cors());
```

Production should restrict origins to `skynav.fredgis.com`.

---

## Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `PORT` | HTTP server port | No | `5002` |
| `COPILOT_MODEL` | OpenAI model for agent | No | `gpt-4o-mini` |
| `SKYNAV_ONTOLOGY_API_URL` | Fabric IQ API endpoint | Yes | — |
| `SKYNAV_ONTOLOGY_NAME` | Ontology name | Yes | `skynav` |
| `SKYNAV_EVENTHOUSE_CLUSTER_URL` | Eventhouse cluster URL | Yes (future) | — |
| `SKYNAV_EVENTHOUSE_DATABASE` | Eventhouse database name | Yes (future) | — |

---

## Error Response Format

All errors follow a consistent schema:

```typescript
{
  error: string;        // Short error code
  message: string;      // Human-readable description
  details?: unknown;    // Optional additional context
}
```

**Status codes**:
- 400 Bad Request — Invalid request parameters
- 403 Forbidden — Authentication/authorization failure
- 404 Not Found — Resource not found
- 500 Internal Server Error — Unexpected server error
- 501 Not Implemented — Placeholder route (telemetry endpoints)
