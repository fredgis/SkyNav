/**
 * Local re-definition of shared SkyNav agent state types.
 * Avoids cross-project imports that violate rootDir constraints.
 * Kept in sync with ../../shared/types.ts.
 */

export interface WeatherLayerState {
  radar: boolean;
  wind: boolean;
  temperature: boolean;
  clouds: boolean;
}

export interface FlightAlert {
  readonly alert_id: string;
  readonly balloon_id: string;
  readonly timestamp: string;
  readonly alert_type: string;
  readonly severity: "info" | "warning" | "critical";
  readonly message: string;
  readonly triggering_metric_value: number;
}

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
  readonly flight_phase: string;
  readonly pilot_name: string;
  readonly battery_pct: number;
}

export interface SkyNavAgentState {
  selectedBalloonId: string | null;
  fleetData: BalloonTelemetry[];
  activeAlerts: FlightAlert[];
  mapCenter: { lat: number; lng: number } | null;
  mapZoom: number | null;
  weatherLayers: WeatherLayerState;
  activeTab: "map" | "ontology";
}

/** Default initial state for the SkyNav agent */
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
