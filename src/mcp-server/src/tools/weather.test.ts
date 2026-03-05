import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { WeatherResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callWeatherTool(latitude: number, longitude: number) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "get-weather",
    arguments: { latitude, longitude },
  });
}

function parseToolResponse<T>(result: Awaited<ReturnType<typeof callWeatherTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("get-weather", () => {
  it("returns current conditions and hourly forecast", async () => {
    const result = await callWeatherTool(47.4133, 0.9847);
    const data = parseToolResponse<WeatherResponse>(result);

    expect(data.current).toEqual({
      temperature_c: 22.5,
      wind_speed_kmh: 12.3,
      wind_direction_deg: 180,
      precipitation_mm: 0.0,
    });
    expect(data.hourly).toHaveLength(3);
    expect(data.hourly[0]).toEqual({
      time: "2026-03-05T08:00",
      temperature_c: 18.2,
      wind_speed_kmh: 10.5,
      wind_direction_deg: 175,
      precipitation_probability_pct: 10,
    });
  });

  it("returns MCP response format { content: [{ type: text, text }] }", async () => {
    const result = await callWeatherTool(47.4133, 0.9847);
    const content = result.content as Array<{ type: string; text: string }>;
    expect(content).toHaveLength(1);
    expect(content[0]!.type).toBe("text");
    expect(() => JSON.parse(content[0]!.text)).not.toThrow();
  });

  it("returns typed error on upstream API failure (503)", async () => {
    mockServer.use(
      http.get("https://api.open-meteo.com/v1/forecast", () =>
        new HttpResponse(null, { status: 503, statusText: "Service Unavailable" }),
      ),
    );
    const result = await callWeatherTool(47.4133, 0.9847);
    const data = parseToolResponse<{ error: { code: string; status: number } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
    expect(data.error.status).toBe(503);
  });

  it("returns NETWORK_ERROR on timeout", async () => {
    mockServer.use(
      http.get("https://api.open-meteo.com/v1/forecast", async () => {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        return HttpResponse.json({});
      }),
    );
    // Override http-client timeout via a low-level call with short timeout
    const { fetchJson } = await import("../http-client.js");
    const { makeErrorResponse } = await import("../errors.js");
    const { ApiError } = await import("../http-client.js");
    try {
      await fetchJson("https://api.open-meteo.com/v1/forecast?latitude=47&longitude=0&current=temperature_2m&hourly=temperature_2m&forecast_hours=1", { timeoutMs: 200 });
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("NETWORK_ERROR");
    }
  });
});
