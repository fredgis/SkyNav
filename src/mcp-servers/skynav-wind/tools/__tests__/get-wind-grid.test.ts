import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { getWindGrid, getWindGridSchema } from "../get-wind-grid.js";

const mockServer = setupServer(
  http.get("https://api.open-meteo.com/v1/forecast", ({ request }) => {
    const url = new URL(request.url);
    const lat = url.searchParams.get("latitude");
    const lon = url.searchParams.get("longitude");

    return HttpResponse.json({
      hourly: {
        windspeed_950hPa: [5.5],
        winddirection_950hPa: [180],
      },
    });
  })
);

beforeEach(() => mockServer.listen({ onUnhandledRequest: "error" }));
afterEach(() => mockServer.resetHandlers());
afterEach(() => mockServer.close());

describe("get-wind-grid", () => {
  it("should validate input schema", () => {
    const validResult = getWindGridSchema.safeParse({
      bbox: { north: 40, south: 35, east: -120, west: -125 },
    });
    expect(validResult.success).toBe(true);

    const invalidResult = getWindGridSchema.safeParse({
      bbox: { north: 100, south: 35, east: -120, west: -125 },
    });
    expect(invalidResult.success).toBe(false);
  });

  it("should return wind vectors for grid points", async () => {
    const input = {
      bbox: { north: 38, south: 37, east: -122, west: -123 },
      altitude_m: 500,
      resolution: 1.0,
    };

    const result = await getWindGrid(input);

    expect(result.vectors.length).toBeGreaterThan(0);
    expect(result.vectors[0]).toHaveProperty("lat");
    expect(result.vectors[0]).toHaveProperty("lon");
    expect(result.vectors[0]).toHaveProperty("u");
    expect(result.vectors[0]).toHaveProperty("v");
    expect(result.vectors[0]).toHaveProperty("speed_kmh");
    expect(result.vectors[0]).toHaveProperty("direction_deg");
    expect(result.vectors[0]?.speed_kmh).toBe(5.5);
    expect(result.vectors[0]?.direction_deg).toBe(180);
  });

  it("should use correct pressure level for altitude", async () => {
    const input = {
      bbox: { north: 37.5, south: 37, east: -122, west: -122.5 },
      altitude_m: 500,
      resolution: 0.5,
    };

    const result = await getWindGrid(input);

    // At 500m, should use 950hPa pressure level
    expect(result.vectors.length).toBeGreaterThan(0);
  });

  it("should handle API errors gracefully", async () => {
    mockServer.use(
      http.get("https://api.open-meteo.com/v1/forecast", () => {
        return new HttpResponse(null, { status: 500 });
      })
    );

    const input = {
      bbox: { north: 38, south: 37, east: -122, west: -123 },
      altitude_m: 500,
      resolution: 1.0,
    };

    const result = await getWindGrid(input);

    // Should return empty array on API failure
    expect(result.vectors).toEqual([]);
  });
});
