import type { ReactElement } from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  BalloonInfoCard,
  FlightPlanCard,
  AlertCard,
  ScoringTable,
} from "./GenerativeUI";
import { FleetStateProvider } from "../hooks/useFleetState";
import type { BalloonTelemetry, FlightPlan, FlightAlert } from "../lib/types";

function renderWithFleetState(ui: ReactElement) {
  return render(<FleetStateProvider>{ui}</FleetStateProvider>);
}

describe("GenerativeUI Components", () => {
  describe("BalloonInfoCard", () => {
    it("should render balloon details with correct flight phase color", () => {
      const mockBalloon: BalloonTelemetry = {
        balloon_id: "B-001",
        timestamp: "2024-01-15T10:30:00Z",
        latitude: 47.41,
        longitude: 0.98,
        altitude_m: 1200,
        heading_deg: 90,
        speed_kmh: 15.5,
        wind_speed_kmh: 12,
        wind_direction_deg: 180,
        temperature_c: 25.5,
        propane_level_pct: 75,
        passenger_count: 4,
        flight_phase: "cruising",
        pilot_name: "Jean Dupont",
        battery_pct: 85,
      };

      renderWithFleetState(<BalloonInfoCard balloon={mockBalloon} />);

      expect(screen.getByText("B-001")).toBeInTheDocument();
      expect(screen.getByText("CRUISING")).toBeInTheDocument();
      expect(screen.getByText("1200m")).toBeInTheDocument();
      expect(screen.getByText("15.5 km/h")).toBeInTheDocument();
      expect(screen.getByText("75%")).toBeInTheDocument();
      expect(screen.getByText("25.5°C")).toBeInTheDocument();
      expect(screen.getByText(/Jean Dupont/)).toBeInTheDocument();
      expect(screen.getByText("Show on Map")).toBeInTheDocument();
    });
  });

  describe("FlightPlanCard", () => {
    it("should render flight plan with flyability score gauge", () => {
      const mockPlan: FlightPlan = {
        id: "FP-001",
        departure_site: "Amboise Castle",
        departure_lat: 47.41,
        departure_lon: 0.98,
        balloon_id: "B-001",
        balloon_name: "Loire Explorer",
        pilot_name: "Jean Dupont",
        planned_date: "2024-01-16",
        takeoff_time: "07:00",
        passenger_count: 4,
        flyability_score: 85,
        wind_summary: "Light winds from NW at 8-12 km/h",
        route_geojson: null,
      };

      renderWithFleetState(<FlightPlanCard plan={mockPlan} />);

      expect(screen.getByText(/Flight Plan: FP-001/)).toBeInTheDocument();
      expect(screen.getByText("85")).toBeInTheDocument();
      expect(screen.getByText(/Loire Explorer/)).toBeInTheDocument();
      expect(screen.getByText(/Jean Dupont/)).toBeInTheDocument();
      expect(screen.getByText(/Amboise Castle/)).toBeInTheDocument();
      expect(screen.getByText(/Light winds from NW/)).toBeInTheDocument();
      expect(screen.getByText("Accept Plan")).toBeInTheDocument();
      expect(screen.getByText("Modify")).toBeInTheDocument();
    });
  });

  describe("AlertCard", () => {
    it("should render critical alert with red styling", () => {
      const mockAlert: FlightAlert = {
        alert_id: "alert-001",
        balloon_id: "B-002",
        alert_type: "low_propane",
        severity: "critical",
        message: "Propane level below 20%",
        timestamp: "2024-01-15T10:30:00Z",
        triggering_metric_value: 15.2,
      };

      renderWithFleetState(<AlertCard alert={mockAlert} />);

      expect(screen.getByText("CRITICAL")).toBeInTheDocument();
      expect(screen.getByText("B-002")).toBeInTheDocument();
      expect(screen.getByText("Propane level below 20%")).toBeInTheDocument();
      expect(screen.getByText("Show on Map")).toBeInTheDocument();
      expect(screen.getByText("Recommend Action")).toBeInTheDocument();
    });

    it("should render warning alert with amber styling", () => {
      const mockAlert: FlightAlert = {
        alert_id: "alert-002",
        balloon_id: "B-003",
        alert_type: "high_wind",
        severity: "warning",
        message: "Wind speed approaching threshold",
        timestamp: "2024-01-15T10:30:00Z",
        triggering_metric_value: 28.5,
      };

      renderWithFleetState(<AlertCard alert={mockAlert} />);

      expect(screen.getByText("WARNING")).toBeInTheDocument();
    });
  });

  describe("ScoringTable", () => {
    it("should render flyability forecast table with sortable columns", () => {
      const mockSlots = [
        {
          time: "07:00",
          flyability_score: 85,
          wind_speed_kmh: 8.5,
          wind_direction_deg: 270,
          temperature_c: 15.2,
        },
        {
          time: "08:00",
          flyability_score: 90,
          wind_speed_kmh: 6.2,
          wind_direction_deg: 280,
          temperature_c: 16.5,
        },
        {
          time: "09:00",
          flyability_score: 75,
          wind_speed_kmh: 12.3,
          wind_direction_deg: 290,
          temperature_c: 18.0,
        },
      ];

      render(<ScoringTable slots={mockSlots} />);

      expect(screen.getByText("Flyability Forecast")).toBeInTheDocument();
      expect(screen.getByText("07:00")).toBeInTheDocument();
      expect(screen.getByText("85")).toBeInTheDocument();
      expect(screen.getByText("8.5 km/h @ 270°")).toBeInTheDocument();
      expect(screen.getAllByText("Schedule")).toHaveLength(3);
    });
  });
});
