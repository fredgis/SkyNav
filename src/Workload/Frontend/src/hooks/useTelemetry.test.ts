import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useTelemetry } from "./useTelemetry";

const mockTelemetryResponse = {
  balloons: [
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
    },
  ],
};

describe("useTelemetry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn() as unknown as typeof globalThis.fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("fetches telemetry on mount", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => mockTelemetryResponse,
    });

    const { result } = renderHook(() => useTelemetry());

    await waitFor(() => {
      expect(result.current.balloons.length).toBe(1);
    });

    expect(result.current.isConnected).toBe(true);
    expect(result.current.lastUpdate).not.toBeNull();
  });

  it("polls every 5 seconds", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => mockTelemetryResponse,
    });

    renderHook(() => useTelemetry());

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(5000);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(2));

    vi.advanceTimersByTime(5000);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(3));
  });

  it("sets isConnected to false on error", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useTelemetry());

    await waitFor(() => {
      expect(result.current.isConnected).toBe(false);
    });
  });

  it("cleans up on unmount", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => mockTelemetryResponse,
    });

    const { unmount } = renderHook(() => useTelemetry());

    unmount();

    const fetchCallsBefore = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    vi.advanceTimersByTime(5000);
    
    // Should not make additional calls after unmount
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(fetchCallsBefore);
  });
});
