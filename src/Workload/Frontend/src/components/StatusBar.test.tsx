import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBar } from "./StatusBar";
import type { BalloonTelemetry, FlightAlert } from "@/lib/types";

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

const mockAlerts: FlightAlert[] = [
  {
    alert_id: "alert-1",
    balloon_id: "B-001",
    alert_type: "low_fuel",
    severity: "warning",
    message: "Low fuel warning",
    timestamp: "2025-01-15T10:00:00Z",
    triggering_metric_value: 18.5,
  },
];

describe("StatusBar", () => {
  it("displays correct balloon counts by phase", () => {
    render(<StatusBar balloons={mockBalloons} alerts={[]} lastUpdate={new Date()} />);
    expect(screen.getByText(/cruising: 1/i)).toBeTruthy();
    expect(screen.getByText(/ascending: 1/i)).toBeTruthy();
  });

  it("shows alert badges with correct counts", () => {
    render(<StatusBar balloons={mockBalloons} alerts={mockAlerts} lastUpdate={new Date()} />);
    expect(screen.getByText(/1 Warning/i)).toBeTruthy();
  });

  it('shows "All Clear" when no alerts', () => {
    render(<StatusBar balloons={mockBalloons} alerts={[]} lastUpdate={new Date()} />);
    expect(screen.getByText(/All Clear/i)).toBeTruthy();
  });

  it("shows connected status when recently updated", () => {
    render(<StatusBar balloons={mockBalloons} alerts={[]} lastUpdate={new Date()} />);
    expect(screen.getByText(/Connected/i)).toBeTruthy();
  });

  it("shows disconnected status when no recent update", () => {
    const oldUpdate = new Date(Date.now() - 20000); // 20 seconds ago
    render(<StatusBar balloons={mockBalloons} alerts={[]} lastUpdate={oldUpdate} />);
    expect(screen.getByText(/Disconnected/i)).toBeTruthy();
  });

  it("displays last update time", () => {
    const now = new Date();
    render(<StatusBar balloons={mockBalloons} alerts={[]} lastUpdate={now} />);
    expect(screen.getByText(new RegExp(now.toLocaleTimeString()))).toBeTruthy();
  });
});
