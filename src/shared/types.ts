// ─── Shared Types — Single Source of Truth for SkyNav Agent ─────────────────
// All domain types, interfaces, and constants live here.
// Frontend re-exports from src/Workload/Frontend/src/lib/types.ts.
// MCP servers import directly.

// ─── Telemetry Payload (14 fields — aligned with specs/001 contract) ───

/** Flight phase enum — matches KQL `flight_phase` column */
export const FLIGHT_PHASES = [
  "preflight",
  "ascending",
  "cruising",
  "descending",
  "landed",
] as const;
export type FlightPhase = (typeof FLIGHT_PHASES)[number];

/** Telemetry payload — 15 fields from IoT simulator (aligned with KQL balloon_telemetry table) */
export interface BalloonTelemetry {
  readonly balloon_id: string;
  readonly timestamp: string; // ISO 8601 UTC
  readonly latitude: number; // -90..90
  readonly longitude: number; // -180..180
  readonly altitude_m: number; // ≥ 0
  readonly heading_deg: number; // 0..360
  readonly speed_kmh: number;
  readonly wind_speed_kmh: number;
  readonly wind_direction_deg: number;
  readonly temperature_c: number;
  readonly propane_level_pct: number; // 0..100
  readonly passenger_count: number;
  readonly flight_phase: FlightPhase;
  readonly pilot_name: string;
  readonly battery_pct: number; // 0..100
}

// ─── Ontology Entities (from Fabric IQ — provided externally) ───

export interface OntologyEntity {
  readonly entity_type:
    | "Balloon"
    | "Pilot"
    | "Flight"
    | "Site"
    | "RestrictedZone"
    | "WeatherWindow";
  readonly id: string;
  readonly properties: Record<string, unknown>;
  readonly relationships: Record<string, string[]>;
}

export interface OntologyRelationship {
  readonly source_type: string;
  readonly target_type: string;
  readonly relation_type: "one_to_many" | "many_to_many";
  readonly relation_name: string;
}

// ─── Agent State (bidirectional via useCoAgent) ───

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

export interface FlightAlert {
  readonly alert_id: string;
  readonly balloon_id: string;
  readonly timestamp: string; // ISO 8601 UTC
  readonly alert_type: string;
  readonly severity: "info" | "warning" | "critical";
  readonly message: string;
  readonly triggering_metric_value: number;
}

export interface WeatherLayerState {
  radar: boolean;
  wind: boolean;
  temperature: boolean;
  clouds: boolean;
}

// ─── Weather Observations (from KQL weather_observations table) ───

export interface WeatherObservation {
  readonly observation_id: string;
  readonly timestamp: string; // ISO 8601 UTC
  readonly latitude: number;
  readonly longitude: number;
  readonly ambient_temperature_c: number;
  readonly humidity_pct: number;
  readonly atmospheric_pressure_mb: number;
  readonly wind_speed_kmh: number;
  readonly wind_direction_deg: number;
}

// ─── Wind Data (from skynav-wind-mcp) ───

export interface WindVector {
  readonly lat: number;
  readonly lon: number;
  readonly u: number; // eastward component m/s
  readonly v: number; // northward component m/s
  readonly speed_kmh: number;
  readonly direction_deg: number;
}

export interface WindProfile {
  readonly altitude_m: number;
  readonly speed_kmh: number;
  readonly direction_deg: number;
  readonly gust_kmh: number;
}

// ─── Landing Site (from recommend_landing_site) ───

export interface LandingSiteRecommendation {
  readonly site_id: string;
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  readonly distance_km: number;
  readonly eta_minutes: number;
  readonly rank: "primary" | "secondary";
}

// ─── Flight Plan (from plan_flight) ───

export interface FlightPlan {
  readonly id: string;
  readonly departure_site: string;
  readonly departure_lat: number;
  readonly departure_lon: number;
  readonly balloon_id: string;
  readonly balloon_name: string;
  readonly pilot_name: string;
  readonly planned_date: string;
  readonly takeoff_time: string;
  readonly passenger_count: number;
  readonly flyability_score: number; // 0..100
  readonly wind_summary: string;
  readonly route_geojson: GeoJSON.LineString | null;
}

// ─── Configuration (environment variables) ───

export interface SkyNavConfig {
  /** Eventhouse cluster URL (provided) */
  readonly eventhouseClusterUrl: string;
  /** Eventhouse database name (provided) */
  readonly eventhouseDatabase: string;
  /** Fabric IQ ontology API URL (provided) */
  readonly ontologyApiUrl: string;
  /** Fabric IQ ontology name (provided) */
  readonly ontologyName: string;
  /** Workload domain */
  readonly domain: string;
  /** AAD app client ID */
  readonly aadClientId: string;
}

// ─── Constants ───

/** Loire Valley bounding box */
export const LOIRE_VALLEY_BOUNDS = {
  north: 47.5,
  south: 47.0,
  east: 1.5,
  west: 0.5,
} as const;

/** Default map center (Amboise) */
export const DEFAULT_MAP_CENTER = { lat: 47.41, lng: 0.98 } as const;
export const DEFAULT_MAP_ZOOM = 11 as const;

/** Balloon marker status → color mapping */
export const FLIGHT_PHASE_COLORS: Record<FlightPhase, string> = {
  preflight: "#6B7280", // gray
  ascending: "#10B981", // green
  cruising: "#3B82F6", // blue
  descending: "#F59E0B", // amber
  landed: "#9CA3AF", // light gray
} as const;

/** Default initial state for the SkyNav agent — used by useFleetState, CopilotSDKAgent, and backend route */
export const INITIAL_AGENT_STATE: SkyNavAgentState = {
  selectedBalloonId: null,
  fleetData: [],
  activeAlerts: [],
  mapCenter: null,
  mapZoom: null,
  weatherLayers: {
    radar: false,
    wind: false,
    temperature: false,
    clouds: false,
  },
  activeTab: "map",
};
