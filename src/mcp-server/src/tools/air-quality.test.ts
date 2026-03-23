import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { AirQualityResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callAirQualityTool(latitude: number, longitude: number) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "get-air-quality",
    arguments: { latitude, longitude },
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callAirQualityTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("get-air-quality", () => {
  it("returns pm2_5, pm10, aqi values", async () => {
    const result = await callAirQualityTool(47.4133, 0.9847);
    const data = parseResponse<AirQualityResponse>(result);

    expect(data.pm2_5).toBe(8.3);
    expect(data.pm10).toBe(15.7);
    expect(data.aqi).toBe(25);
  });

  it("returns typed error on upstream failure", async () => {
    mockServer.use(
      http.get("https://air-quality-api.open-meteo.com/v1/air-quality", () =>
        new HttpResponse(null, { status: 503, statusText: "Service Unavailable" }),
      ),
    );
    const result = await callAirQualityTool(47.4133, 0.9847);
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
  });

  it("handles location with no monitoring data", async () => {
    mockServer.use(
      http.get("https://air-quality-api.open-meteo.com/v1/air-quality", () =>
        HttpResponse.json({
          current: { pm2_5: 0, pm10: 0, european_aqi: 0 },
        }),
      ),
    );
    const result = await callAirQualityTool(0.0, 0.0);
    const data = parseResponse<AirQualityResponse>(result);
    expect(data.pm2_5).toBe(0);
    expect(data.pm10).toBe(0);
    expect(data.aqi).toBe(0);
  });
});
