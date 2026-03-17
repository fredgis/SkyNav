import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MapContainer } from "react-leaflet";
import { BalloonMarker } from "./BalloonMarker";
import type { BalloonTelemetry } from "@/lib/types";

const mockBalloon: BalloonTelemetry = {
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
};

describe("BalloonMarker", () => {
  it("renders marker on map", () => {
    const onClick = vi.fn();
    const { container } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <BalloonMarker balloon={mockBalloon} isSelected={false} onClick={onClick} />
      </MapContainer>
    );
    expect(container.querySelector(".balloon-marker")).toBeTruthy();
  });

  it("applies selected class when selected", () => {
    const onClick = vi.fn();
    const { container } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <BalloonMarker balloon={mockBalloon} isSelected={true} onClick={onClick} />
      </MapContainer>
    );
    expect(container.querySelector(".balloon-marker--selected")).toBeTruthy();
  });

  it("calls onClick when marker is clicked", async () => {
    const onClick = vi.fn();
    const { container } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <BalloonMarker balloon={mockBalloon} isSelected={false} onClick={onClick} />
      </MapContainer>
    );

    const marker = container.querySelector(".balloon-marker");
    if (marker) {
      await userEvent.click(marker);
      expect(onClick).toHaveBeenCalled();
    }
  });
});
