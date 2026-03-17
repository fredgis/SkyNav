// ─── Local MCP-server type definitions ───────────────────────────────────────
// Duplicated from src/shared/types.ts to avoid rootDir violations.
// Only includes the types actually consumed by the MCP server tools.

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
