import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  getCurrentWeather,
  getCurrentWeatherSchema,
} from "../get-current-weather.js";

const mockServer = setupServer(
  http.get("https://api.open-meteo.com/v1/forecast", () => {
    return HttpResponse.json({
      latitude: 47.26976,
      longitude: 0.9375,
      current: {
        time: "2026-03-20T14:00",
        temperature_2m: 13.6,
        relative_humidity_2m: 72,
        surface_pressure: 1014.2,
        wind_speed_10m: 18.4,
        wind_direction_10m: 64,
      },
    });
  }),
);

beforeEach(() => mockServer.listen({ onUnhandledRequest: "error" }));
afterEach(() => mockServer.resetHandlers());
afterEach(() => mockServer.close());

describe("get-current-weather", () => {
  it("should validate input schema", () => {
    const validResult = getCurrentWeatherSchema.safeParse({
      latitude: 47.25,
      longitude: 0.98,
    });
    expect(validResult.success).toBe(true);

    const invalidResult = getCurrentWeatherSchema.safeParse({
      latitude: -95,
      longitude: 0.98,
    });
    expect(invalidResult.success).toBe(false);
  });

  it("should return current weather fields from Open-Meteo", async () => {
    const result = await getCurrentWeather({
      latitude: 47.25,
      longitude: 0.98,
    });

    expect(result).toEqual({
      observation: {
        timestamp: "2026-03-20T14:00",
        latitude: 47.26976,
        longitude: 0.9375,
        temperature_c: 13.6,
        humidity_pct: 72,
        pressure_hpa: 1014.2,
        wind_speed_kmh: 18.4,
        wind_direction_deg: 64,
      },
    });
  });
});
