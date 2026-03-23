# Data Model: MCP Geospatial Tools Server

**Feature**: 005-mcp-server  
**Date**: 2026-03-05

## Zod Input Schemas

### WeatherInput

Input schema for the `get-weather` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `latitude` | `z.number()` | min(-90), max(90) | Latitude in decimal degrees |
| `longitude` | `z.number()` | min(-180), max(180) | Longitude in decimal degrees |

### WindProfileInput

Input schema for the `get-wind-profile` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `latitude` | `z.number()` | min(-90), max(90) | Latitude in decimal degrees |
| `longitude` | `z.number()` | min(-180), max(180) | Longitude in decimal degrees |

### NotamInput

Input schema for the `get-notams` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `minLatitude` | `z.number()` | min(-90), max(90) | Southern bound of the bounding box |
| `maxLatitude` | `z.number()` | min(-90), max(90) | Northern bound of the bounding box |
| `minLongitude` | `z.number()` | min(-180), max(180) | Western bound of the bounding box |
| `maxLongitude` | `z.number()` | min(-180), max(180) | Eastern bound of the bounding box |
| `startDate` | `z.string()` | ISO 8601 date | Start of the effective date range |
| `endDate` | `z.string()` | ISO 8601 date | End of the effective date range |
| `minAltitudeFt` | `z.number()` | optional, min(0) | Minimum affected altitude in feet |
| `maxAltitudeFt` | `z.number()` | optional | Maximum affected altitude in feet |

**Cross-field validation**: `maxLatitude` must be > `minLatitude`; `maxLongitude` must be > `minLongitude`; bounding box diagonal must be < 500 km (prevents global queries).

### GeocodeInput

Input schema for the `geocode` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `mode` | `z.enum()` | `"forward"` \| `"reverse"` | Geocoding direction |
| `query` | `z.string()` | optional, non-empty | Place name for forward geocoding |
| `latitude` | `z.number()` | optional, min(-90), max(90) | Latitude for reverse geocoding |
| `longitude` | `z.number()` | optional, min(-180), max(180) | Longitude for reverse geocoding |

**Cross-field validation**: If `mode` is `"forward"`, `query` is required. If `mode` is `"reverse"`, `latitude` and `longitude` are required.

### ElevationInput

Input schema for the `get-elevation` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `latitude` | `z.number()` | min(-90), max(90) | Latitude in decimal degrees |
| `longitude` | `z.number()` | min(-180), max(180) | Longitude in decimal degrees |

### SunTimesInput

Input schema for the `get-sun-times` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `latitude` | `z.number()` | min(-90), max(90) | Latitude in decimal degrees |
| `longitude` | `z.number()` | min(-180), max(180) | Longitude in decimal degrees |
| `date` | `z.string()` | optional, ISO 8601 date | Date for sun times (defaults to today) |

### AirQualityInput

Input schema for the `get-air-quality` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `latitude` | `z.number()` | min(-90), max(90) | Latitude in decimal degrees |
| `longitude` | `z.number()` | min(-180), max(180) | Longitude in decimal degrees |

### SearchPoisInput

Input schema for the `search-pois` tool.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `latitude` | `z.number()` | min(-90), max(90) | Search center latitude |
| `longitude` | `z.number()` | min(-180), max(180) | Search center longitude |
| `radiusMeters` | `z.number()` | min(100), max(50000), default(5000) | Search radius in meters |
| `tag` | `z.string()` | non-empty | OSM amenity or leisure tag to filter (e.g., "park", "helipad") |

---

## Response Types

### WeatherResponse

Returned by `get-weather`.

| Field | Type | Description |
|-------|------|-------------|
| `current.temperature_c` | `number` | Current temperature in Celsius |
| `current.wind_speed_kmh` | `number` | Current wind speed in km/h |
| `current.wind_direction_deg` | `number` | Current wind direction in degrees |
| `current.precipitation_mm` | `number` | Current precipitation in mm |
| `hourly` | `HourlyForecast[]` | 24-hour forecast array |

#### HourlyForecast

| Field | Type | Description |
|-------|------|-------------|
| `time` | `string` | ISO 8601 timestamp |
| `temperature_c` | `number` | Forecasted temperature |
| `wind_speed_kmh` | `number` | Forecasted wind speed |
| `wind_direction_deg` | `number` | Forecasted wind direction |
| `precipitation_probability_pct` | `number` | Precipitation probability (0–100) |

---

### WindProfileResponse

Returned by `get-wind-profile`.

| Field | Type | Description |
|-------|------|-------------|
| `levels` | `WindLevel[]` | Wind data at 4 pressure levels |

#### WindLevel

| Field | Type | Description |
|-------|------|-------------|
| `pressure_hpa` | `number` | Pressure level (925, 850, 700, 500) |
| `altitude_m` | `number` | Approximate altitude in meters |
| `wind_speed_kmh` | `number` | Wind speed at this level |
| `wind_direction_deg` | `number` | Wind direction at this level |

---

### NotamResponse

Returned by `get-notams`.

| Field | Type | Description |
|-------|------|-------------|
| `notams` | `Notam[]` | List of active NOTAMs (may be empty) |

#### Notam

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | NOTAM identifier |
| `text` | `string` | NOTAM description text |
| `effectiveStart` | `string` | ISO 8601 effective start date |
| `effectiveEnd` | `string` | ISO 8601 effective end date |
| `altitudeLowerFt` | `number \| null` | Lower altitude bound in feet |
| `altitudeUpperFt` | `number \| null` | Upper altitude bound in feet |
| `location` | `string` | Affected location description |

---

### GeocodeResponse

Returned by `geocode`.

| Field | Type | Description |
|-------|------|-------------|
| `latitude` | `number` | Resolved latitude |
| `longitude` | `number` | Resolved longitude |
| `displayName` | `string` | Human-readable location name or address |

---

### ElevationResponse

Returned by `get-elevation`.

| Field | Type | Description |
|-------|------|-------------|
| `elevation_m` | `number` | Terrain elevation in meters above sea level |
| `latitude` | `number` | Queried latitude |
| `longitude` | `number` | Queried longitude |

---

### SunTimesResponse

Returned by `get-sun-times`.

| Field | Type | Description |
|-------|------|-------------|
| `dawn` | `string` | ISO 8601 timestamp for civil dawn |
| `sunrise` | `string` | ISO 8601 timestamp for sunrise |
| `solarNoon` | `string` | ISO 8601 timestamp for solar noon |
| `sunset` | `string` | ISO 8601 timestamp for sunset |
| `dusk` | `string` | ISO 8601 timestamp for civil dusk |

**Invariant**: `dawn` < `sunrise` < `solarNoon` < `sunset` < `dusk`

---

### AirQualityResponse

Returned by `get-air-quality`.

| Field | Type | Description |
|-------|------|-------------|
| `pm2_5` | `number` | PM2.5 concentration in μg/m³ |
| `pm10` | `number` | PM10 concentration in μg/m³ |
| `aqi` | `number` | European Air Quality Index |

---

### SearchPoisResponse

Returned by `search-pois`.

| Field | Type | Description |
|-------|------|-------------|
| `pois` | `PointOfInterest[]` | List of nearby POIs (may be empty) |

#### PointOfInterest

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | POI name (may be empty for unnamed features) |
| `type` | `string` | OSM tag value (e.g., "park", "helipad") |
| `latitude` | `number` | POI latitude |
| `longitude` | `number` | POI longitude |
| `distance_m` | `number` | Distance from search origin in meters |

---

### ToolError

Returned by any tool on failure.

| Field | Type | Description |
|-------|------|-------------|
| `error.code` | `string` | Error category: `VALIDATION_ERROR`, `UPSTREAM_ERROR`, `NETWORK_ERROR`, `INVALID_RESPONSE`, `MISSING_CREDENTIAL` |
| `error.message` | `string` | Human-readable error description |
| `error.status` | `number \| undefined` | HTTP status code when applicable |

---

## State Transitions

N/A — The MCP server is stateless. Each tool invocation is an independent request-response cycle with no server-side state.

## Entity Relationships

```
McpServer (skynav-mcp)
  └── registers 8 Tool instances
        └── each Tool has:
              ├── name (string identifier)
              ├── inputSchema (Zod schema with .describe())
              └── handler (async function → ToolResponse | ToolError)
                    └── calls httpClient.fetchJson()
                          └── external API → JSON → typed response
```
