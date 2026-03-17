"use strict";
// ─── Shared Types — Single Source of Truth for SkyNav Agent ─────────────────
// All domain types, interfaces, and constants live here.
// Frontend re-exports from src/Workload/Frontend/src/lib/types.ts.
// MCP servers import directly.
Object.defineProperty(exports, "__esModule", { value: true });
exports.INITIAL_AGENT_STATE = exports.FLIGHT_PHASE_COLORS = exports.DEFAULT_MAP_ZOOM = exports.DEFAULT_MAP_CENTER = exports.LOIRE_VALLEY_BOUNDS = exports.FLIGHT_PHASES = void 0;
// ─── Telemetry Payload (14 fields — aligned with specs/001 contract) ───
/** Flight phase enum — matches KQL `flight_phase` column */
exports.FLIGHT_PHASES = [
    "preflight",
    "ascending",
    "cruising",
    "descending",
    "landed",
];
// ─── Constants ───
/** Loire Valley bounding box */
exports.LOIRE_VALLEY_BOUNDS = {
    north: 47.5,
    south: 47.0,
    east: 1.5,
    west: 0.5,
};
/** Default map center (Amboise) */
exports.DEFAULT_MAP_CENTER = { lat: 47.41, lng: 0.98 };
exports.DEFAULT_MAP_ZOOM = 11;
/** Balloon marker status → color mapping */
exports.FLIGHT_PHASE_COLORS = {
    preflight: "#6B7280", // gray
    ascending: "#10B981", // green
    cruising: "#3B82F6", // blue
    descending: "#F59E0B", // amber
    landed: "#9CA3AF", // light gray
};
/** Default initial state for the SkyNav agent — used by useFleetState, CopilotSDKAgent, and backend route */
exports.INITIAL_AGENT_STATE = {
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
//# sourceMappingURL=types.js.map