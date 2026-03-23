import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WeatherToolbar } from "./WeatherToolbar";
import type { WeatherLayerState } from "@/lib/types";

describe("WeatherToolbar", () => {
  const mockLayers: WeatherLayerState = {
    radar: false,
    wind: false,
    temperature: false,
    clouds: false,
  };

  it("renders all four toggle buttons", () => {
    const mockToggle = vi.fn();
    render(<WeatherToolbar layers={mockLayers} onToggle={mockToggle} />);

    expect(screen.getByText("Radar")).toBeInTheDocument();
    expect(screen.getByText("Wind")).toBeInTheDocument();
    expect(screen.getByText("Temp")).toBeInTheDocument();
    expect(screen.getByText("Clouds")).toBeInTheDocument();
  });

  it("calls onToggle with correct layer key when button clicked", async () => {
    const user = userEvent.setup();
    const mockToggle = vi.fn();
    render(<WeatherToolbar layers={mockLayers} onToggle={mockToggle} />);

    await user.click(screen.getByText("Wind"));
    expect(mockToggle).toHaveBeenCalledWith("wind");

    await user.click(screen.getByText("Radar"));
    expect(mockToggle).toHaveBeenCalledWith("radar");

    await user.click(screen.getByText("Temp"));
    expect(mockToggle).toHaveBeenCalledWith("temperature");

    await user.click(screen.getByText("Clouds"));
    expect(mockToggle).toHaveBeenCalledWith("clouds");
  });

  it("applies primary appearance to active buttons", () => {
    const activeLayers: WeatherLayerState = {
      radar: true,
      wind: false,
      temperature: true,
      clouds: false,
    };
    const mockToggle = vi.fn();
    const { container } = render(<WeatherToolbar layers={activeLayers} onToggle={mockToggle} />);

    const activeButtons = container.querySelectorAll(".weather-toolbar__button--active");
    expect(activeButtons).toHaveLength(2);
  });

  it("applies secondary appearance to inactive buttons", () => {
    const mockToggle = vi.fn();
    render(<WeatherToolbar layers={mockLayers} onToggle={mockToggle} />);

    const radarButton = screen.getByText("Radar").closest("button");
    expect(radarButton).toHaveAttribute("data-fui-appearance", "secondary");
  });

  it("displays correct icons for each layer", () => {
    const mockToggle = vi.fn();
    const { container } = render(<WeatherToolbar layers={mockLayers} onToggle={mockToggle} />);

    expect(container.textContent).toContain("🌧️");
    expect(container.textContent).toContain("💨");
    expect(container.textContent).toContain("🌡️");
    expect(container.textContent).toContain("☁️");
  });
});
