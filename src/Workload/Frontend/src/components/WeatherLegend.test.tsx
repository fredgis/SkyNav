import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { WeatherLegend } from "./WeatherLegend";
import type { WeatherLayerState } from "@/lib/types";

describe("WeatherLegend", () => {
  it("renders nothing when no layers are active", () => {
    const layers: WeatherLayerState = {
      radar: false,
      wind: false,
      temperature: false,
      clouds: false,
    };

    const { container } = render(<WeatherLegend layers={layers} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders legend when at least one layer is active", () => {
    const layers: WeatherLayerState = {
      radar: false,
      wind: true,
      temperature: false,
      clouds: false,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.getByText("Weather Layers")).toBeInTheDocument();
  });

  it("shows wind scale when wind layer is active", () => {
    const layers: WeatherLayerState = {
      radar: false,
      wind: true,
      temperature: false,
      clouds: false,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.getByText("💨 Wind Speed")).toBeInTheDocument();
    expect(screen.getByText("<10 km/h")).toBeInTheDocument();
    expect(screen.getByText("10-20 km/h")).toBeInTheDocument();
    expect(screen.getByText(">20 km/h")).toBeInTheDocument();
  });

  it("shows temperature scale when temperature layer is active", () => {
    const layers: WeatherLayerState = {
      radar: false,
      wind: false,
      temperature: true,
      clouds: false,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.getByText("🌡️ Temperature")).toBeInTheDocument();
    expect(screen.getByText("<5°C")).toBeInTheDocument();
    expect(screen.getByText("10-15°C")).toBeInTheDocument();
    expect(screen.getByText("20°C")).toBeInTheDocument();
    expect(screen.getByText(">30°C")).toBeInTheDocument();
  });

  it("shows radar scale when radar layer is active", () => {
    const layers: WeatherLayerState = {
      radar: true,
      wind: false,
      temperature: false,
      clouds: false,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.getByText("🌧️ Precipitation")).toBeInTheDocument();
    expect(screen.getByText("Light → Heavy")).toBeInTheDocument();
  });

  it("shows clouds scale when clouds layer is active", () => {
    const layers: WeatherLayerState = {
      radar: false,
      wind: false,
      temperature: false,
      clouds: true,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.getByText("☁️ Cloud Cover")).toBeInTheDocument();
    expect(screen.getByText("Light")).toBeInTheDocument();
    expect(screen.getByText("Moderate")).toBeInTheDocument();
    expect(screen.getByText("Heavy")).toBeInTheDocument();
  });

  it("shows multiple scales when multiple layers are active", () => {
    const layers: WeatherLayerState = {
      radar: true,
      wind: true,
      temperature: true,
      clouds: false,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.getByText("💨 Wind Speed")).toBeInTheDocument();
    expect(screen.getByText("🌡️ Temperature")).toBeInTheDocument();
    expect(screen.getByText("🌧️ Precipitation")).toBeInTheDocument();
  });

  it("does not show scale for inactive layers", () => {
    const layers: WeatherLayerState = {
      radar: false,
      wind: true,
      temperature: false,
      clouds: false,
    };

    render(<WeatherLegend layers={layers} />);
    expect(screen.queryByText("🌡️ Temperature")).not.toBeInTheDocument();
    expect(screen.queryByText("🌧️ Precipitation")).not.toBeInTheDocument();
    expect(screen.queryByText("☁️ Cloud Cover")).not.toBeInTheDocument();
  });
});
