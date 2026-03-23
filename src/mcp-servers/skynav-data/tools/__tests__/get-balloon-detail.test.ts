import { describe, it, expect, vi, beforeEach } from "vitest";
import { getBalloonDetail, getBalloonDetailSchema } from "../get-balloon-detail.js";
import type { KqlExecutor } from "../../kql-executor.js";

describe("get-balloon-detail", () => {
  let mockExecutor: KqlExecutor;

  beforeEach(() => {
    mockExecutor = {
      query: vi.fn(),
    } as unknown as KqlExecutor;
  });

  it("should validate input schema", () => {
    const validResult = getBalloonDetailSchema.safeParse({
      balloon_id: "B-001",
    });
    expect(validResult.success).toBe(true);

    const invalidResult = getBalloonDetailSchema.safeParse({});
    expect(invalidResult.success).toBe(false);
  });

  it("should return last 10 readings for a balloon", async () => {
    const mockRows = Array.from({ length: 10 }, (_, i) => ({
      balloon_id: "B-001",
      timestamp: `2024-06-15T10:${30 - i}:00Z`,
      latitude: 37.7749,
      longitude: -122.4194,
      altitude_m: 500 + i * 10,
      vertical_speed_ms: 0.5,
      temperature_c: 25,
      envelope_pressure_pa: 101325,
      fuel_level_pct: 75,
      battery_voltage_v: 12.5,
      gps_satellites: 8,
      gps_hdop: 1.2,
      wind_speed_kmh: 10,
      wind_direction_deg: 180,
    }));

    vi.spyOn(mockExecutor, "query").mockResolvedValue(mockRows);

    const result = await getBalloonDetail(mockExecutor, { balloon_id: "B-001" });

    expect(result.readings).toHaveLength(10);
    expect(result.readings[0]?.balloon_id).toBe("B-001");
    expect(mockExecutor.query).toHaveBeenCalledWith(
      expect.stringContaining('balloon_id == "B-001"')
    );
  });

  it("should handle non-existent balloon", async () => {
    vi.spyOn(mockExecutor, "query").mockResolvedValue([]);

    const result = await getBalloonDetail(mockExecutor, { balloon_id: "B-999" });

    expect(result.readings).toHaveLength(0);
  });
});
