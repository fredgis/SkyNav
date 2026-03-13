# SkyNav Wind MCP Server Contract

**MCP Server**: `skynav-wind`  
**Version**: 1.0.0  
**Purpose**: Query wind conditions at balloon altitudes using Open-Meteo pressure-level API

---

## Configuration

**No configuration required** — uses public Open-Meteo API endpoints.

---

## Data Source

All tools fetch data from **Open-Meteo Forecast API** pressure-level variables:

- **Base URL**: `https://api.open-meteo.com/v1/forecast`
- **Model**: `gfs_seamless` (Global Forecast System)
- **Variables**: `windspeed_{pressure}hPa`, `winddirection_{pressure}hPa`
- **Forecast horizon**: 1 day (24 hours)

---

## Altitude-to-Pressure Mapping

Balloon altitude is mapped to standard atmospheric pressure levels:

| Altitude (m) | Pressure (hPa) | Notes |
|--------------|----------------|-------|
| 0 – 200      | 1000           | Near surface level |
| 200 – 500    | 950            | Low-altitude ballooning |
| 500 – 800    | 925            | Typical cruising altitude |
| 800 – 1200   | 850            | High-altitude ballooning |
| 1200+        | 700            | Extreme altitude (rare) |

This mapping is implemented in `altitudeToPressureLevel(altitude_m: number): number`.

---

## Tool 1: `get_wind_grid`

**Description**: Get a grid of wind vectors over a geographic bounding box at a specific altitude (for map overlay rendering).

### Input Schema (Zod)

```typescript
z.object({
  bbox: z.object({
    north: z.number().min(-90).max(90).describe("Northern boundary latitude"),
    south: z.number().min(-90).max(90).describe("Southern boundary latitude"),
    east: z.number().min(-180).max(180).describe("Eastern boundary longitude"),
    west: z.number().min(-180).max(180).describe("Western boundary longitude")
  }),
  altitude_m: z.number().default(500).describe("Altitude in meters (default: 500m)"),
  resolution: z.number().default(0.25).describe("Grid resolution in degrees (default: 0.25)")
})
```

### Algorithm

1. Map `altitude_m` → pressure level (e.g., 500m → 950hPa)
2. Generate grid points: `for lat in [south..north] step resolution, for lon in [west..east] step resolution`
3. For each grid point, fetch Open-Meteo forecast at that lat/lon and pressure level
4. Extract `windspeed` (m/s) and `winddirection` (degrees)
5. Calculate u/v components: `u = speed * sin((direction - 180) * π/180)`, `v = speed * cos((direction - 180) * π/180)`
6. Return all vectors as a flat array

### Output Example

```json
{
  "vectors": [
    {
      "lat": 47.0,
      "lon": 0.5,
      "u": -2.34,
      "v": 3.67,
      "speed_kmh": 15.8,
      "direction_deg": 225
    },
    {
      "lat": 47.0,
      "lon": 0.75,
      "u": -2.41,
      "v": 3.72,
      "speed_kmh": 16.1,
      "direction_deg": 226
    },
    {
      "lat": 47.0,
      "lon": 1.0,
      "u": -2.53,
      "v": 3.89,
      "speed_kmh": 16.7,
      "direction_deg": 227
    },
    {
      "lat": 47.25,
      "lon": 0.5,
      "u": -2.18,
      "v": 3.51,
      "speed_kmh": 15.0,
      "direction_deg": 224
    }
  ]
}
```

**Use case**: Rendered as animated wind particles or arrows on the fleet map.

---

## Tool 2: `get_wind_at_altitude`

**Description**: Get a vertical wind profile (wind at multiple altitudes) for a single lat/lon point.

### Input Schema (Zod)

```typescript
z.object({
  latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees")
})
```

### Algorithm

1. Query Open-Meteo at the given lat/lon for all 4 altitude levels:
   - 200m (1000hPa)
   - 500m (950hPa)
   - 800m (925hPa)
   - 1200m (850hPa)
2. For each level, extract `windspeed` and `winddirection`
3. Return as a vertical profile array

### Output Example

```json
{
  "profile": [
    {
      "altitude_m": 200,
      "pressure_hpa": 1000,
      "speed_kmh": 12.3,
      "direction_deg": 220
    },
    {
      "altitude_m": 500,
      "pressure_hpa": 950,
      "speed_kmh": 15.8,
      "direction_deg": 225
    },
    {
      "altitude_m": 800,
      "pressure_hpa": 925,
      "speed_kmh": 18.4,
      "direction_deg": 230
    },
    {
      "altitude_m": 1200,
      "pressure_hpa": 850,
      "speed_kmh": 22.1,
      "direction_deg": 235
    }
  ]
}
```

**Use case**: Pilot decision-making — "If I ascend to 800m, wind speed increases to 18 km/h from SW."

---

## Tool 3: `get_wind_forecast`

**Description**: Get a 24-hour wind forecast at a single lat/lon and altitude (time series).

### Input Schema (Zod)

```typescript
z.object({
  latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
  altitude_m: z.number().default(500).describe("Altitude in meters (default: 500m)")
})
```

### Algorithm

1. Map `altitude_m` → pressure level (e.g., 500m → 950hPa)
2. Fetch Open-Meteo hourly forecast for the next 24 hours at that pressure level
3. Extract `time`, `windspeed`, `winddirection` arrays
4. Iterate through all hours, converting speed from m/s to km/h

### Output Example

```json
{
  "forecast": [
    {
      "timestamp": "2024-06-15T09:00:00Z",
      "speed_kmh": 15.8,
      "direction_deg": 225
    },
    {
      "timestamp": "2024-06-15T10:00:00Z",
      "speed_kmh": 16.2,
      "direction_deg": 227
    },
    {
      "timestamp": "2024-06-15T11:00:00Z",
      "speed_kmh": 17.1,
      "direction_deg": 230
    },
    {
      "timestamp": "2024-06-15T12:00:00Z",
      "speed_kmh": 18.5,
      "direction_deg": 232
    },
    {
      "timestamp": "2024-06-15T13:00:00Z",
      "speed_kmh": 19.3,
      "direction_deg": 235
    }
  ]
}
```

**Use case**: Flight planning — "Wind will be favorable between 09:00-11:00, then increases after noon."

---

## Data Flow

```
Copilot SDK → MCP Protocol → skynav-wind-mcp → Open-Meteo API
                                                      │
                                                      └─ GET /v1/forecast?latitude={lat}&longitude={lon}
                                                            &hourly=windspeed_{pressure}hPa,winddirection_{pressure}hPa
                                                            &models=gfs_seamless&forecast_days=1
```

All API calls are unauthenticated (public API).

---

## Wind Component Calculation

Wind direction is "from" (meteorological convention), so we rotate by 180° before calculating components:

```typescript
const directionRad = ((direction - 180) * Math.PI) / 180;
const u = speed * Math.sin(directionRad);  // eastward component
const v = speed * Math.cos(directionRad);  // northward component
```

**Example**:
- Wind from 225° (southwest) at 10 m/s
- Rotated: 225° - 180° = 45°
- u = 10 * sin(45°) ≈ 7.07 m/s (eastward)
- v = 10 * cos(45°) ≈ 7.07 m/s (northward)
- Result: wind blowing toward northeast

---

## Error Handling

All tools throw errors with structured messages:

```typescript
{
  "error": "Failed to fetch wind forecast",
  "message": "Open-Meteo API returned 503",
  "timestamp": "2024-06-15T08:42:17Z"
}
```

Copilot SDK receives these as MCP error responses and surfaces them to the user.
