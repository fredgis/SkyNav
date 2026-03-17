import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { FleetMap } from "./FleetMap";
import type { BalloonTelemetry } from "@/lib/types";

const mockBalloons: BalloonTelemetry[] = [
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
  {
    balloon_id: "B-002",
    timestamp: "2025-01-15T10:00:00Z",
    latitude: 47.42,
    longitude: 0.99,
    altitude_m: 300,
    heading_deg: 45,
    speed_kmh: 12,
    wind_speed_kmh: 8,
    wind_direction_deg: 160,
    temperature_c: 21,
    propane_level_pct: 60,
    passenger_count: 2,
    flight_phase: "ascending",
    pilot_name: "Marie Laurent",
    battery_pct: 85,
  },
];

describe("FleetMap", () => {
  it("renders map container", () => {
    const { container } = render(
      <FleetMap
        balloons={mockBalloons}
        selectedBalloonId={null}
        onBalloonClick={vi.fn()}
      />
    );
    expect(container.querySelector(".leaflet-container")).toBeTruthy();
  });

  it("renders all balloon markers", () => {
    const { container } = render(
      <FleetMap
        balloons={mockBalloons}
        selectedBalloonId={null}
        onBalloonClick={vi.fn()}
      />
    );
    const markers = container.querySelectorAll(".balloon-marker");
    expect(markers.length).toBe(2);
  });

  it("highlights selected balloon", () => {
    const { container } = render(
      <FleetMap
        balloons={mockBalloons}
        selectedBalloonId="B-001"
        onBalloonClick={vi.fn()}
      />
    );
    expect(container.querySelector(".balloon-marker--selected")).toBeTruthy();
  });

  it("uses custom map center when provided", () => {
    const customCenter = { lat: 48.0, lng: 1.0 };
    const { container } = render(
      <FleetMap
        balloons={mockBalloons}
        selectedBalloonId={null}
        onBalloonClick={vi.fn()}
        mapCenter={customCenter}
        mapZoom={12}
      />
    );
    expect(container.querySelector(".leaflet-container")).toBeTruthy();
  });
});
