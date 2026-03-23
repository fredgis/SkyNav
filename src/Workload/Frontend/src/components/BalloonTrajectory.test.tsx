import { describe, it, expect } from "vitest";
import { getTrajectoryEndpointMarkers } from "./BalloonTrajectory";
import type { BalloonTelemetry } from "@/lib/types";

const mockTrajectory: BalloonTelemetry[] = [
  {
    balloon_id: "B-001",
    timestamp: "2025-01-15T09:55:00Z",
    latitude: 47.39,
    longitude: 0.96,
    altitude_m: 350,
    heading_deg: 45,
    speed_kmh: 12,
    wind_speed_kmh: 9,
    wind_direction_deg: 170,
    temperature_c: 20,
    propane_level_pct: 82,
    passenger_count: 4,
    flight_phase: "ascending",
    pilot_name: "Jean Dupont",
    battery_pct: 88,
  },
  {
    balloon_id: "B-001",
    timestamp: "2025-01-15T10:00:00Z",
    latitude: 47.41,
    longitude: 0.98,
    altitude_m: 500,
    heading_deg: 90,
    speed_kmh: 15,
    wind_speed_kmh: 10,
    wind_direction_deg: 180,
    temperature_c: 22,
    propane_level_pct: 75,
    passenger_count: 4,
    flight_phase: "cruising",
    pilot_name: "Jean Dupont",
    battery_pct: 85,
  },
];

describe("BalloonTrajectory", () => {
  it("renders both endpoint markers by default", () => {
    expect(getTrajectoryEndpointMarkers(mockTrajectory)).toHaveLength(2);
  });

  it("hides the latest endpoint marker when it matches the selected balloon", () => {
    const markers = getTrajectoryEndpointMarkers(mockTrajectory, "B-001");
    expect(markers).toHaveLength(1);
    expect(markers[0]?.point.timestamp).toBe("2025-01-15T09:55:00Z");
  });
});
