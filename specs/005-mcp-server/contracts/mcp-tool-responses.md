# MCP Tool Response Contracts

**Feature**: 005-mcp-server  
**Date**: 2026-03-05  
**Purpose**: Define the external interface contracts for the MCP server's 8 geospatial tools

## MCP Response Format

Every tool — success or failure — returns exactly this shape to the MCP client:

```typescript
{
  content: [
    {
      type: "text",
      text: string  // JSON.stringify(SuccessPayload | ErrorPayload)
    }
  ]
}
```

The `text` field contains a JSON-serialized payload. Clients must `JSON.parse()` the text to access structured data.

---

## Tool Discovery Contract

When a client sends a tool discovery request, the server responds with all 8 tools. Each tool entry includes:

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Tool identifier (kebab-case) |
| `description` | `string` | Human-readable purpose (from handler) |
| `inputSchema` | `object` | JSON Schema derived from the Zod schema |

### Registered Tools

| Name | Description |
|------|-------------|
| `get-weather` | Get current weather conditions and 24-hour forecast for a location |
| `get-wind-profile` | Get wind speed and direction at multiple altitude levels |
| `get-notams` | Get active aviation notices (NOTAMs) for a geographic area and date range |
| `geocode` | Resolve a place name to coordinates (forward) or coordinates to an address (reverse) |
| `get-elevation` | Get terrain elevation in meters at a geographic point |
| `get-sun-times` | Get dawn, sunrise, solar noon, sunset, and dusk times for a location |
| `get-air-quality` | Get PM2.5, PM10, and AQI values for a location |
| `search-pois` | Search for nearby points of interest by amenity or leisure type |

---

## Success Response Contracts

### get-weather

```json
{
  "current": {
    "temperature_c": 22.5,
    "wind_speed_kmh": 12.3,
    "wind_direction_deg": 180,
    "precipitation_mm": 0.0
  },
  "hourly": [
    {
      "time": "2026-03-05T08:00:00",
      "temperature_c": 18.2,
      "wind_speed_kmh": 10.5,
      "wind_direction_deg": 175,
      "precipitation_probability_pct": 10
    }
  ]
}
```

### get-wind-profile

```json
{
  "levels": [
    { "pressure_hpa": 925, "altitude_m": 750, "wind_speed_kmh": 15.2, "wind_direction_deg": 200 },
    { "pressure_hpa": 850, "altitude_m": 1500, "wind_speed_kmh": 22.8, "wind_direction_deg": 210 },
    { "pressure_hpa": 700, "altitude_m": 3000, "wind_speed_kmh": 35.1, "wind_direction_deg": 240 },
    { "pressure_hpa": 500, "altitude_m": 5500, "wind_speed_kmh": 50.3, "wind_direction_deg": 260 }
  ]
}
```

### get-notams

```json
{
  "notams": [
    {
      "id": "A0123/26",
      "text": "TEMPORARY FLIGHT RESTRICTION - AIRSHOW",
      "effectiveStart": "2026-03-05T06:00:00Z",
      "effectiveEnd": "2026-03-05T18:00:00Z",
      "altitudeLowerFt": 0,
      "altitudeUpperFt": 5000,
      "location": "LFOT Amboise"
    }
  ]
}
```

Empty result (no active NOTAMs): `{ "notams": [] }`

### geocode

Forward mode:
```json
{
  "latitude": 47.4133,
  "longitude": 0.9847,
  "displayName": "Amboise, Indre-et-Loire, Centre-Val de Loire, France"
}
```

Reverse mode:
```json
{
  "latitude": 47.4133,
  "longitude": 0.9847,
  "displayName": "2 Rue Victor Hugo, 37400 Amboise, France"
}
```

### get-elevation

```json
{
  "elevation_m": 65,
  "latitude": 47.4133,
  "longitude": 0.9847
}
```

### get-sun-times

```json
{
  "dawn": "2026-03-05T06:42:00+01:00",
  "sunrise": "2026-03-05T07:15:00+01:00",
  "solarNoon": "2026-03-05T13:02:00+01:00",
  "sunset": "2026-03-05T18:49:00+01:00",
  "dusk": "2026-03-05T19:22:00+01:00"
}
```

### get-air-quality

```json
{
  "pm2_5": 8.3,
  "pm10": 15.7,
  "aqi": 25
}
```

### search-pois

```json
{
  "pois": [
    {
      "name": "Parc des Mini-Châteaux",
      "type": "park",
      "latitude": 47.4045,
      "longitude": 0.9712,
      "distance_m": 1250
    }
  ]
}
```

Empty result (no matching POIs): `{ "pois": [] }`

---

## Error Response Contract

All errors follow the same shape, regardless of which tool returns them:

```json
{
  "error": {
    "code": "UPSTREAM_ERROR",
    "message": "OpenMeteo API returned HTTP 503: Service temporarily unavailable",
    "status": 503
  }
}
```

### Error Codes

| Code | When | Example |
|------|------|---------|
| `VALIDATION_ERROR` | Zod input validation fails | Invalid latitude > 90 |
| `UPSTREAM_ERROR` | External API returns 4xx/5xx | FAA API returns 401 Unauthorized |
| `NETWORK_ERROR` | HTTP request fails (timeout, DNS, connection) | Connection refused to nominatim.org |
| `INVALID_RESPONSE` | API returns non-JSON (e.g., HTML error page) | Open-Elevation returns HTML 502 |
| `MISSING_CREDENTIAL` | Required env var not set | `SKYNAV_FAA_API_KEY` not defined |
