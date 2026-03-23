import { describe, it, expect, vi, beforeEach } from "vitest";
import { getFleetStatus, getFleetStatusSchema } from "../get-fleet-status.js";
import type { KqlExecutor } from "../../kql-executor.js";

describe("get-fleet-status", () => {
  let mockExecutor: KqlExecutor;

  beforeEach(() => {
    mockExecutor = {
      query: vi.fn(),
    } as unknown as KqlExecutor;
  });

  it("should validate empty schema", () => {
    const result = getFleetStatusSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("should return all balloon positions", async () => {
    const mockRows = [
      {
        balloon_id: "B-001",
        timestamp: "2024-06-15T10:30:00Z",
        latitude: 37.7749,
        longitude: -122.4194,
        altitude_m: 500,
        vertical_speed_ms: 0.5,
        temperature_c: 25,
        envelope_pressure_pa: 101325,
        fuel_level_pct: 75,
        battery_voltage_v: 12.5,
        gps_satellites: 8,
        gps_hdop: 1.2,
        wind_speed_kmh: 10,
        wind_direction_deg: 180,
      },
      {
        balloon_id: "B-002",
        timestamp: "2024-06-15T10:30:00Z",
        latitude: 37.8,
        longitude: -122.5,
        altitude_m: 600,
        vertical_speed_ms: 0.3,
        temperature_c: 24,
        envelope_pressure_pa: 101325,
        fuel_level_pct: 80,
        battery_voltage_v: 12.6,
        gps_satellites: 9,
        gps_hdop: 1.1,
        wind_speed_kmh: 12,
        wind_direction_deg: 190,
      },
    ];

    vi.spyOn(mockExecutor, "query").mockResolvedValue(mockRows);

    const result = await getFleetStatus(mockExecutor);

    expect(result.balloons).toHaveLength(2);
    expect(result.balloons[0]?.balloon_id).toBe("B-001");
    expect(result.balloons[1]?.balloon_id).toBe("B-002");
    expect(mockExecutor.query).toHaveBeenCalledWith(
      expect.stringContaining("arg_max(timestamp, *)")
    );
  });

  it("should handle empty results", async () => {
    vi.spyOn(mockExecutor, "query").mockResolvedValue([]);

    const result = await getFleetStatus(mockExecutor);

    expect(result.balloons).toHaveLength(0);
  });
});
