# Agent State Contract

**Interface**: `SkyNavAgentState`  
**Purpose**: Bidirectional state synchronization between the conversational agent and the React UI

---

## Overview

The `SkyNavAgentState` interface defines a shared state object that is:
- **Read** by the agent to understand the current UI context
- **Written** by the agent to control UI elements (map pan/zoom, balloon selection, weather layers)
- **Read** by the React UI to reflect agent-driven changes
- **Written** by the React UI to inform the agent of user interactions

State is synchronized via **CopilotKit's `useCoAgent` hook** which provides bidirectional delta updates.

---

## TypeScript Interface

```typescript
export interface SkyNavAgentState {
  /** Currently selected balloon (click on map or agent selects) */
  selectedBalloonId: string | null;

  /** All balloon positions for map rendering */
  fleetData: BalloonTelemetry[];

  /** Active alerts from Activator */
  activeAlerts: FlightAlert[];

  /** Map center override (agent can pan the map) */
  mapCenter: { lat: number; lng: number } | null;

  /** Map zoom override */
  mapZoom: number | null;

  /** Active weather layers */
  weatherLayers: WeatherLayerState;

  /** Current view tab */
  activeTab: "map" | "ontology";
}
```

---

## Field Definitions

### `selectedBalloonId`

- **Type**: `string | null`
- **Default**: `null`
- **Description**: The balloon_id of the currently focused balloon (shown in detail panel, centered on map)
- **Agent can set**: ✅ Yes — "Show me details for balloon B-001" → agent sets `selectedBalloonId = "B-001"`
- **UI can set**: ✅ Yes — User clicks a balloon marker → UI sets `selectedBalloonId = "B-001"`
- **Delta event**: `{ selectedBalloonId: "B-001" }` or `{ selectedBalloonId: null }` to clear

**Example user interaction**:
```
User: "What's the status of balloon B-002?"
Agent: Sets selectedBalloonId = "B-002"
UI: Map pans to B-002, detail panel opens, marker highlighted
```

---

### `fleetData`

- **Type**: `BalloonTelemetry[]`
- **Default**: `[]`
- **Description**: Array of all balloon telemetry records (from Eventhouse or WebSocket stream)
- **Agent can set**: ❌ No — read-only for agent (fetched via `get_fleet_status` tool)
- **UI can set**: ✅ Yes — UI polls Eventhouse or receives WebSocket updates
- **Delta event**: Full array replacement `{ fleetData: [...] }`

**Example payload**:
```json
{
  "fleetData": [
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
    }
  ]
}
```

---

### `activeAlerts`

- **Type**: `FlightAlert[]`
- **Default**: `[]`
- **Description**: Active alerts from Fabric Activator (low fuel, restricted zone, weather warnings)
- **Agent can set**: ❌ No — alerts are pushed via `/api/webhook/activator` from Fabric
- **UI can set**: ✅ Yes — UI updates when webhook receives new alerts
- **Delta event**: Full array replacement `{ activeAlerts: [...] }`

**FlightAlert structure**:
```typescript
export interface FlightAlert {
  readonly id: string;
  readonly balloon_id: string;
  readonly rule_name: string;
  readonly severity: "info" | "warning" | "critical";
  readonly message: string;
  readonly timestamp: string;
  readonly payload: Record<string, unknown>;
}
```

**Example payload**:
```json
{
  "activeAlerts": [
    {
      "id": "ALT-2024-061501",
      "balloon_id": "B-001",
      "rule_name": "low_fuel",
      "severity": "warning",
      "message": "Fuel level below 30% — consider landing within 15 minutes",
      "timestamp": "2024-06-15T08:40:00Z",
      "payload": { "fuel_level_pct": 28.5 }
    }
  ]
}
```

---

### `mapCenter`

- **Type**: `{ lat: number; lng: number } | null`
- **Default**: `null` (uses default center from `DEFAULT_MAP_CENTER`)
- **Description**: Override for map center (agent can pan the map to a location)
- **Agent can set**: ✅ Yes — "Show me the Loire Valley" → agent sets `mapCenter = { lat: 47.41, lng: 0.98 }`
- **UI can set**: ✅ Yes — User drags the map → UI clears override `mapCenter = null`
- **Delta event**: `{ mapCenter: { lat: 47.41, lng: 0.98 } }` or `{ mapCenter: null }`

**Example user interaction**:
```
User: "Pan the map to Amboise"
Agent: Geocodes "Amboise" → { lat: 47.4123, lng: 0.9876 }
Agent: Sets mapCenter = { lat: 47.4123, lng: 0.9876 }
UI: Map smoothly pans to new center
```

---

### `mapZoom`

- **Type**: `number | null`
- **Default**: `null` (uses default zoom from `DEFAULT_MAP_ZOOM`)
- **Description**: Override for map zoom level (agent can zoom in/out)
- **Agent can set**: ✅ Yes — "Zoom in on balloon B-001" → agent sets `mapZoom = 14`
- **UI can set**: ✅ Yes — User scrolls to zoom → UI clears override `mapZoom = null`
- **Delta event**: `{ mapZoom: 14 }` or `{ mapZoom: null }`

**Zoom level reference**:
- 9: Regional view (entire Loire Valley)
- 11: Area view (Amboise + surroundings) — **default**
- 13: City view (single town)
- 15: Street view (close-up on balloon)

---

### `weatherLayers`

- **Type**: `WeatherLayerState`
- **Default**: `{ radar: false, wind: false, temperature: false, clouds: false }`
- **Description**: Toggle state for weather overlay layers on the map
- **Agent can set**: ✅ Yes — "Show wind overlay" → agent sets `weatherLayers.wind = true`
- **UI can set**: ✅ Yes — User clicks weather layer toggle button
- **Delta event**: `{ weatherLayers: { wind: true, radar: false, temperature: false, clouds: false } }`

**WeatherLayerState structure**:
```typescript
export interface WeatherLayerState {
  radar: boolean;       // Precipitation radar (RainViewer API)
  wind: boolean;        // Animated wind particles (get_wind_grid)
  temperature: boolean; // Temperature heatmap (Open-Meteo)
  clouds: boolean;      // Cloud cover overlay (Open-Meteo)
}
```

**Example user interaction**:
```
User: "Turn on the wind layer"
Agent: Sets weatherLayers = { radar: false, wind: true, temperature: false, clouds: false }
UI: Wind particles animate on the map
```

---

### `activeTab`

- **Type**: `"map" | "ontology"`
- **Default**: `"map"`
- **Description**: Which main view tab is active (map or ontology graph)
- **Agent can set**: ✅ Yes — "Switch to ontology view" → agent sets `activeTab = "ontology"`
- **UI can set**: ✅ Yes — User clicks tab buttons
- **Delta event**: `{ activeTab: "ontology" }`

**Example user interaction**:
```
User: "Show me the relationship between balloons and pilots"
Agent: Sets activeTab = "ontology"
UI: Switches from map to force-directed graph view
```

---

## Bidirectional Sync Rules

| Field | Agent Reads | Agent Writes | UI Reads | UI Writes | Notes |
|-------|-------------|--------------|----------|-----------|-------|
| `selectedBalloonId` | ✅ | ✅ | ✅ | ✅ | Both can select/deselect |
| `fleetData` | ✅ | ❌ | ✅ | ✅ | Agent reads from tools, UI updates from WebSocket |
| `activeAlerts` | ✅ | ❌ | ✅ | ✅ | Agent reads for context, UI receives from webhook |
| `mapCenter` | ✅ | ✅ | ✅ | ✅ | Both can pan the map |
| `mapZoom` | ✅ | ✅ | ✅ | ✅ | Both can zoom |
| `weatherLayers` | ✅ | ✅ | ✅ | ✅ | Both can toggle layers |
| `activeTab` | ✅ | ✅ | ✅ | ✅ | Both can switch views |

---

## State Delta Events

State updates are sent as **delta events** via AG-UI SSE:

```json
{
  "type": "STATE_UPDATE",
  "delta": {
    "selectedBalloonId": "B-001",
    "mapCenter": { "lat": 47.4123, "lng": 0.9876 },
    "mapZoom": 14
  },
  "timestamp": 1718442137000
}
```

The React UI merges deltas into the current state using:

```typescript
const [state, setState] = useState<SkyNavAgentState>(initialState);

// On receiving STATE_UPDATE event:
setState(prev => ({ ...prev, ...event.delta }));
```

---

## Initial State

```typescript
export const initialState: SkyNavAgentState = {
  selectedBalloonId: null,
  fleetData: [],
  activeAlerts: [],
  mapCenter: null,
  mapZoom: null,
  weatherLayers: {
    radar: false,
    wind: false,
    temperature: false,
    clouds: false
  },
  activeTab: "map"
};
```

---

## Example Scenario: Agent-Driven UI Control

**User**: "Show me balloon B-001 with wind overlay enabled"

**Agent actions**:
1. Reads current `state.fleetData` to get B-001 position
2. Sets state delta:
   ```json
   {
     "selectedBalloonId": "B-001",
     "mapCenter": { "lat": 47.4123, "lng": 0.9876 },
     "mapZoom": 14,
     "weatherLayers": { "radar": false, "wind": true, "temperature": false, "clouds": false }
   }
   ```
3. Sends `STATE_UPDATE` event via AG-UI SSE

**UI reactions**:
1. Map pans to `(47.4123, 0.9876)` with zoom level 14
2. Balloon B-001 marker is highlighted
3. Detail panel opens showing B-001 telemetry
4. Wind particle overlay animates on the map
5. Wind layer toggle button shows "active" state

**User sees**: The map smoothly transitions to B-001 with wind visualization, all controlled by natural language.
