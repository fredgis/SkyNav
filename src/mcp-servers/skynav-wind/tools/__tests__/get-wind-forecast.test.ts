import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  getWindForecast,
  getWindForecastSchema,
} from "../get-wind-forecast.js";

let requestedHourly: string | null = null;

const mockServer = setupServer(
  http.get("https://api.open-meteo.com/v1/forecast", ({ request }) => {
    const url = new URL(request.url);
    requestedHourly = url.searchParams.get("hourly");

    return HttpResponse.json({
      hourly: {
        time: ["2026-03-20T00:00", "2026-03-20T01:00"],
        windspeed_950hPa: [5.5, 6.1],
        winddirection_950hPa: [180, 190],
      },
    });
  }),
);

beforeEach(() => {
  requestedHourly = null;
  mockServer.listen({ onUnhandledRequest: "error" });
});
afterEach(() => mockServer.resetHandlers());
afterEach(() => mockServer.close());

describe("get-wind-forecast", () => {
  it("should validate input schema", () => {
    const validResult = getWindForecastSchema.safeParse({
      latitude: 47.25,
      longitude: 0.98,
      altitude_m: 500,
    });
    expect(validResult.success).toBe(true);

    const invalidResult = getWindForecastSchema.safeParse({
      latitude: 47.25,
      longitude: 181,
    });
    expect(invalidResult.success).toBe(false);
  });

  it("should request forecast without the invalid time hourly field", async () => {
    const result = await getWindForecast({
      latitude: 47.25,
      longitude: 0.98,
      altitude_m: 500,
    });

    expect(requestedHourly).toBe("windspeed_950hPa,winddirection_950hPa");
    expect(result.forecast).toEqual([
      {
        timestamp: "2026-03-20T00:00",
        speed_kmh: 5.5,
        direction_deg: 180,
      },
      {
        timestamp: "2026-03-20T01:00",
        speed_kmh: 6.1,
        direction_deg: 190,
      },
    ]);
  });
});
