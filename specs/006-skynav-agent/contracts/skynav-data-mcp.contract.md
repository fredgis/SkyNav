# SkyNav Data MCP Server Contract

**MCP Server**: `skynav-data`  
**Version**: 1.0.0  
**Purpose**: Query KQL Eventhouse for balloon telemetry, flight history, alerts, and flight planning

---

## Configuration

The server requires two environment variables:

| Variable | Description | Example |
|----------|-------------|---------|
| `SKYNAV_EVENTHOUSE_CLUSTER_URL` | Eventhouse cluster URL | `https://eventhouse.fabric.microsoft.com/...` |
| `SKYNAV_EVENTHOUSE_DATABASE` | Database name | `skynav_telemetry` |

Missing configuration throws a startup error.

---

## Data Flow

```
Copilot SDK → MCP Protocol → skynav-data-mcp → KqlExecutor → Eventhouse
                                                                    │
                                                                    ├─ balloon_telemetry
                                                                    ├─ flight_alerts
                                                                    └─ (other tables)
```

All tools execute KQL queries against the configured Eventhouse cluster and return JSON results.

---

## Tool 1: `get_fleet_status`

**Description**: Get the latest telemetry for all balloons in the fleet (one record per balloon).

### Input Schema (Zod)

```typescript
z.object({})
```

No input parameters required.

### KQL Query

```kql
balloon_telemetry
| summarize arg_max(timestamp, *) by balloon_id
| order by balloon_id asc
```

### Output Example

```json
{
  "balloons": [
    {
      "balloon_id": "B-001",
      "timestamp": "2024-06-15T08:42:17Z",
      "latitude": 47.4123,
      "longitude": 0.9876,
      "altitude_m": 487.5,
      "vertical_speed_ms": 0.8,
      "temperature_c": 65.2,
      "envelope_pressure_pa": 101325,
      "fuel_level_pct": 73.5,
      "battery_voltage_v": 12.8,
      "gps_satellites": 12,
      "gps_hdop": 0.9,
      "wind_speed_kmh": 12.3,
      "wind_direction_deg": 225
    },
    {
      "balloon_id": "B-002",
      "timestamp": "2024-06-15T08:42:19Z",
      "latitude": 47.3987,
      "longitude": 1.0234,
      "altitude_m": 0.0,
      "vertical_speed_ms": 0.0,
      "temperature_c": 22.1,
      "envelope_pressure_pa": 101325,
      "fuel_level_pct": 100.0,
      "battery_voltage_v": 13.1,
      "gps_satellites": 11,
      "gps_hdop": 0.8,
      "wind_speed_kmh": 8.7,
      "wind_direction_deg": 180
    }
  ]
}
```

---

## Tool 2: `get_balloon_detail`

**Description**: Get the last 10 telemetry readings for a specific balloon (time-series history).

### Input Schema (Zod)

```typescript
z.object({
  balloon_id: z.string().describe("Unique balloon identifier (e.g., B-001)")
})
```

### KQL Query

```kql
balloon_telemetry
| where balloon_id == "${input.balloon_id}"
| top 10 by timestamp desc
```

### Output Example

```json
{
  "readings": [
    {
      "balloon_id": "B-001",
      "timestamp": "2024-06-15T08:42:17Z",
      "latitude": 47.4123,
      "longitude": 0.9876,
      "altitude_m": 487.5,
      "vertical_speed_ms": 0.8,
      "temperature_c": 65.2,
      "envelope_pressure_pa": 101325,
      "fuel_level_pct": 73.5,
      "battery_voltage_v": 12.8,
      "gps_satellites": 12,
      "gps_hdop": 0.9,
      "wind_speed_kmh": 12.3,
      "wind_direction_deg": 225
    },
    {
      "balloon_id": "B-001",
      "timestamp": "2024-06-15T08:42:07Z",
      "latitude": 47.4121,
      "longitude": 0.9874,
      "altitude_m": 485.0,
      "vertical_speed_ms": 0.9,
      "temperature_c": 65.0,
      "envelope_pressure_pa": 101330,
      "fuel_level_pct": 73.6,
      "battery_voltage_v": 12.8,
      "gps_satellites": 12,
      "gps_hdop": 0.9,
      "wind_speed_kmh": 12.1,
      "wind_direction_deg": 224
    }
  ]
}
```

---

## Tool 3: `get_flight_history`

**Description**: Get the GPS trajectory for a balloon over a time window (for map polyline rendering).

### Input Schema (Zod)

```typescript
z.object({
  balloon_id: z.string().describe("Unique balloon identifier (e.g., B-001)"),
  hours: z.number().default(2).describe("Number of hours of history to retrieve")
})
```

### KQL Query

```kql
balloon_telemetry
| where balloon_id == "${input.balloon_id}"
| where timestamp > ago(${input.hours}h)
| project latitude, longitude, altitude_m, timestamp
| order by timestamp asc
```

### Output Example

```json
{
  "positions": [
    {
      "lat": 47.410,
      "lon": 0.985,
      "altitude_m": 0.0,
      "timestamp": "2024-06-15T06:30:00Z"
    },
    {
      "lat": 47.411,
      "lon": 0.986,
      "altitude_m": 123.5,
      "timestamp": "2024-06-15T06:35:00Z"
    },
    {
      "lat": 47.412,
      "lon": 0.987,
      "altitude_m": 487.5,
      "timestamp": "2024-06-15T08:42:17Z"
    }
  ]
}
```

---

## Tool 4: `get_active_alerts`

**Description**: Get all active flight alerts (severity ≥ warning), optionally filtered by balloon.

### Input Schema (Zod)

```typescript
z.object({
  balloon_id: z.string().optional().describe("Optional balloon identifier to filter alerts")
})
```

### KQL Query

```kql
flight_alerts
| where severity in ("warning", "critical")
${input.balloon_id ? `| where balloon_id == "${input.balloon_id}"` : ""}
| order by timestamp desc
```

### Output Example

```json
{
  "alerts": [
    {
      "alert_id": "ALT-2024-061501",
      "balloon_id": "B-001",
      "severity": "warning",
      "alert_type": "low_fuel",
      "message": "Fuel level below 30% — consider landing within 15 minutes",
      "timestamp": "2024-06-15T08:40:00Z",
      "acknowledged": false
    },
    {
      "alert_id": "ALT-2024-061502",
      "balloon_id": "B-003",
      "severity": "critical",
      "alert_type": "restricted_zone",
      "message": "Approaching restricted zone 'Loire Valley Wildlife Reserve' (2.3 km)",
      "timestamp": "2024-06-15T08:38:15Z",
      "acknowledged": false
    }
  ]
}
```

---

## Tool 5: `recommend_landing_site`

**Description**: Find safe landing sites near a balloon's current position based on wind and distance.

### Input Schema (Zod)

```typescript
z.object({
  latitude: z.number().min(-90).max(90).describe("Current latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Current longitude in decimal degrees"),
  altitude_m: z.number().min(0).describe("Current altitude in meters"),
  wind_speed_kmh: z.number().min(0).describe("Current wind speed in km/h")
})
```

### KQL Query

**Note**: This tool currently uses an in-memory mock. In production, it would query the ontology `Site` entities via the `skynav-ontology-mcp` server, then calculate distances and safety scores.

### Output Example

```json
{
  "sites": [
    {
      "site_id": "S-001",
      "name": "Meadowlands Park",
      "latitude": 47.4623,
      "longitude": 1.0076,
      "distance_km": 5.6,
      "safety_score": 94,
      "wind_compatibility": "SAFE",
      "surface_type": "grass"
    },
    {
      "site_id": "S-002",
      "name": "Valley Fields",
      "latitude": 47.3823,
      "longitude": 1.0276,
      "distance_km": 8.2,
      "safety_score": 82,
      "wind_compatibility": "SAFE",
      "surface_type": "grass"
    }
  ]
}
```

---

## Tool 6: `plan_flight`

**Description**: Generate a flight plan with flyability score, weather summary, and recommendations.

### Input Schema (Zod)

```typescript
z.object({
  departure_location: z.string().describe("Departure location name or address"),
  passenger_count: z.number().min(1).max(8).describe("Number of passengers"),
  preferred_date: z.string().describe("Preferred flight date (ISO 8601)")
})
```

### KQL Query

**Note**: This tool currently uses an in-memory mock. In production, it would orchestrate:
- Geocoding via Nominatim (external API)
- Weather via Open-Meteo (external API)
- Wind via `skynav-wind-mcp` tools
- Ontology query for available balloons/pilots via `skynav-ontology-mcp`
- NOTAM check via `get_notams`

### Output Example

```json
{
  "plan": {
    "departure_location": "Amboise, France",
    "departure_coords": {
      "latitude": 47.4123,
      "longitude": 0.9876
    },
    "passenger_count": 4,
    "preferred_date": "2024-06-20T06:30:00Z",
    "flyability_score": 86,
    "weather_summary": "Clear skies, temperature 22°C, visibility 10km",
    "wind_summary": "Light winds 5-10 km/h from NW, suitable for ballooning",
    "available_balloons": ["B-001", "B-003"],
    "available_pilots": ["P-101", "P-102"],
    "notam_warnings": 0,
    "recommendations": [
      "Optimal launch window: 06:30-07:30 local time",
      "Expected flight duration: 60-90 minutes",
      "Landing sites within 15km radius available"
    ]
  }
}
```

---

## Tool 7: `get_notams`

**Description**: Retrieve active NOTAMs (Notices to Airmen) for a geographic bounding box and optional altitude.

### Input Schema (Zod)

```typescript
z.object({
  bbox: z.object({
    north: z.number().min(-90).max(90).describe("Northern boundary latitude"),
    south: z.number().min(-90).max(90).describe("Southern boundary latitude"),
    east: z.number().min(-180).max(180).describe("Eastern boundary longitude"),
    west: z.number().min(-180).max(180).describe("Western boundary longitude")
  }).describe("Bounding box for NOTAM search"),
  altitude_m: z.number().min(0).optional().describe("Optional altitude filter in meters")
})
```

### KQL Query

**Note**: This tool currently uses an in-memory mock. In production, it would query the FAA NOTAM API or equivalent aviation data service.

### Output Example

```json
{
  "notams": [
    {
      "id": "NOTAM-2024-001",
      "text": "AIRSPACE RESTRICTION: Temporary flight restriction for special event",
      "effective_start": "2024-06-15T06:00:00Z",
      "effective_end": "2024-06-15T18:00:00Z",
      "area_geojson": {
        "type": "Polygon",
        "coordinates": [
          [
            [0.5, 47.0],
            [1.5, 47.0],
            [1.5, 47.5],
            [0.5, 47.5],
            [0.5, 47.0]
          ]
        ]
      }
    }
  ]
}
```

---

## Error Handling

All tools throw errors with structured messages:

```typescript
{
  "error": "KQL execution failed",
  "message": "Table 'balloon_telemetry' not found",
  "timestamp": "2024-06-15T08:42:17Z"
}
```

Copilot SDK receives these as MCP error responses and surfaces them to the user.
