import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  getWindAtAltitude,
  getWindAtAltitudeSchema,
} from "../get-wind-at-altitude.js";

const SPEED_BY_PRESSURE: Record<number, number> = {
  1000: 12.3,
  950: 15.5,
  925: 18.1,
  850: 21.4,
};

const DIRECTION_BY_PRESSURE: Record<number, number> = {
  1000: 70,
  950: 90,
  925: 110,
  850: 130,
};

const mockServer = setupServer(
  http.get("https://api.open-meteo.com/v1/forecast", ({ request }) => {
    const url = new URL(request.url);
    const hourly = url.searchParams.get("hourly") ?? "";
    const match = hourly.match(/windspeed_(\d+)hPa/);
    const pressure = match ? Number(match[1]) : 1000;

    return HttpResponse.json({
      hourly: {
        [`windspeed_${pressure}hPa`]: [SPEED_BY_PRESSURE[pressure] ?? 0],
        [`winddirection_${pressure}hPa`]: [DIRECTION_BY_PRESSURE[pressure] ?? 0],
      },
    });
  }),
);

beforeEach(() => mockServer.listen({ onUnhandledRequest: "error" }));
afterEach(() => mockServer.resetHandlers());
afterEach(() => mockServer.close());

describe("get-wind-at-altitude", () => {
  it("should validate input schema", () => {
    const validResult = getWindAtAltitudeSchema.safeParse({
      latitude: 47.25,
      longitude: 0.98,
    });
    expect(validResult.success).toBe(true);

    const invalidResult = getWindAtAltitudeSchema.safeParse({
      latitude: 100,
      longitude: 0.98,
    });
    expect(invalidResult.success).toBe(false);
  });

  it("should preserve Open-Meteo windspeed units in km/h", async () => {
    const result = await getWindAtAltitude({
      latitude: 47.25,
      longitude: 0.98,
    });

    expect(result.profile).toHaveLength(4);
    expect(result.profile[0]).toEqual({
      altitude_m: 200,
      pressure_hpa: 1000,
      speed_kmh: 12.3,
      direction_deg: 70,
    });
    expect(result.profile[3]).toEqual({
      altitude_m: 1200,
      pressure_hpa: 850,
      speed_kmh: 21.4,
      direction_deg: 130,
    });
  });
});
