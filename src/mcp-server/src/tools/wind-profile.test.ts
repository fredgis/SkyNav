import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { WindProfileResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callWindProfileTool(latitude: number, longitude: number) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "get-wind-profile",
    arguments: { latitude, longitude },
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callWindProfileTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("get-wind-profile", () => {
  it("returns wind data at 4 pressure levels", async () => {
    const result = await callWindProfileTool(47.4133, 0.9847);
    const data = parseResponse<WindProfileResponse>(result);

    expect(data.levels).toHaveLength(4);
    expect(data.levels[0]).toEqual({
      pressure_hpa: 925,
      altitude_m: 750,
      wind_speed_kmh: 15.2,
      wind_direction_deg: 200,
    });
    expect(data.levels[3]).toEqual({
      pressure_hpa: 500,
      altitude_m: 5500,
      wind_speed_kmh: 50.3,
      wind_direction_deg: 260,
    });
  });

  it("returns typed error on upstream failure", async () => {
    mockServer.use(
      http.get("https://api.open-meteo.com/v1/forecast", () =>
        new HttpResponse(null, { status: 500, statusText: "Internal Server Error" }),
      ),
    );
    const result = await callWindProfileTool(47.4133, 0.9847);
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
  });

  it("returns error when pressure-level data is empty", async () => {
    mockServer.use(
      http.get("https://api.open-meteo.com/v1/forecast", () =>
        HttpResponse.json({
          hourly: {
            time: [],
            wind_speed_925hPa: [], wind_direction_925hPa: [],
            wind_speed_850hPa: [], wind_direction_850hPa: [],
            wind_speed_700hPa: [], wind_direction_700hPa: [],
            wind_speed_500hPa: [], wind_direction_500hPa: [],
          },
        }),
      ),
    );
    const result = await callWindProfileTool(47.4133, 0.9847);
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
  });
});
