/** Flight phase enum — matches KQL `flight_phase` column */
export declare const FLIGHT_PHASES: readonly ["preflight", "ascending", "cruising", "descending", "landed"];
export type FlightPhase = (typeof FLIGHT_PHASES)[number];
/** Telemetry payload — 14 frozen fields from IoT simulator */
export interface BalloonTelemetry {
    readonly balloon_id: string;
    readonly timestamp: string;
    readonly latitude: number;
    readonly longitude: number;
    readonly altitude_m: number;
    readonly heading_deg: number;
    readonly speed_kmh: number;
    readonly wind_speed_kmh: number;
    readonly wind_direction_deg: number;
    readonly temperature_c: number;
    readonly propane_level_pct: number;
    readonly passenger_count: number;
    readonly flight_phase: FlightPhase;
    readonly pilot_name: string;
}
export interface OntologyEntity {
    readonly entity_type: "Balloon" | "Pilot" | "Flight" | "Site" | "RestrictedZone" | "WeatherWindow";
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
export interface SkyNavAgentState {
    /** Currently selected balloon (click on map or agent selects) */
    selectedBalloonId: string | null;
    /** All balloon positions for map rendering */
    fleetData: BalloonTelemetry[];
    /** Active alerts from Activator */
    activeAlerts: FlightAlert[];
    /** Map center override (agent can pan the map) */
    mapCenter: {
        lat: number;
        lng: number;
    } | null;
    /** Map zoom override */
    mapZoom: number | null;
    /** Active weather layers */
    weatherLayers: WeatherLayerState;
    /** Current view tab */
    activeTab: "map" | "ontology";
}
export interface FlightAlert {
    readonly id: string;
    readonly balloon_id: string;
    readonly rule_name: string;
    readonly severity: "info" | "warning" | "critical";
    readonly message: string;
    readonly timestamp: string;
    readonly payload: Record<string, unknown>;
}
export interface WeatherLayerState {
    radar: boolean;
    wind: boolean;
    temperature: boolean;
    clouds: boolean;
}
export interface WindVector {
    readonly lat: number;
    readonly lon: number;
    readonly u: number;
    readonly v: number;
    readonly speed_kmh: number;
    readonly direction_deg: number;
}
export interface WindProfile {
    readonly altitude_m: number;
    readonly speed_kmh: number;
    readonly direction_deg: number;
    readonly gust_kmh: number;
}
export interface LandingSiteRecommendation {
    readonly site_id: string;
    readonly name: string;
    readonly lat: number;
    readonly lon: number;
    readonly distance_km: number;
    readonly eta_minutes: number;
    readonly rank: "primary" | "secondary";
}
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
    readonly flyability_score: number;
    readonly wind_summary: string;
    readonly route_geojson: GeoJSON.LineString | null;
}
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
/** Loire Valley bounding box */
export declare const LOIRE_VALLEY_BOUNDS: {
    readonly north: 47.5;
    readonly south: 47;
    readonly east: 1.5;
    readonly west: 0.5;
};
/** Default map center (Amboise) */
export declare const DEFAULT_MAP_CENTER: {
    readonly lat: 47.41;
    readonly lng: 0.98;
};
export declare const DEFAULT_MAP_ZOOM: 11;
/** Balloon marker status → color mapping */
export declare const FLIGHT_PHASE_COLORS: Record<FlightPhase, string>;
/** Default initial state for the SkyNav agent — used by useFleetState, CopilotSDKAgent, and backend route */
export declare const INITIAL_AGENT_STATE: SkyNavAgentState;
