// ─── Barrel re-export — all types come from src/shared/types.ts (single source of truth) ───
export {
  FLIGHT_PHASES,
  LOIRE_VALLEY_BOUNDS,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  FLIGHT_PHASE_COLORS,
  INITIAL_AGENT_STATE,
} from "@shared/types";

export type {
  FlightPhase,
  BalloonTelemetry,
  OntologyEntity,
  OntologyRelationship,
  SkyNavAgentState,
  FlightAlert,
  WeatherObservation,
  WeatherLayerState,
  WindVector,
  WindProfile,
  LandingSiteRecommendation,
  FlightPlan,
  SkyNavConfig,
} from "@shared/types";
