import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getCurrentWeatherFromMcp,
  getWindAtAltitudeFromMcp,
  getWindForecastFromMcp,
} from "../wind-mcp-client.js";

const currentDir = dirname(fileURLToPath(import.meta.url));
const fixturePath = resolve(currentDir, "fixtures", "fake-wind-mcp.cjs");

describe("wind-mcp-client", () => {
  beforeEach(() => {
    process.env["SKYNAV_WIND_MCP_PATH"] = fixturePath;
  });

  afterEach(() => {
    delete process.env["SKYNAV_WIND_MCP_PATH"];
  });

  it("calls get_current_weather through the MCP bridge", async () => {
    const result = await getCurrentWeatherFromMcp({
      latitude: 47.25,
      longitude: 0.98,
    });

    expect(result.observation.wind_speed_kmh).toBe(18.4);
    expect(result.observation.temperature_c).toBe(13.6);
  });

  it("calls get_wind_at_altitude through the MCP bridge", async () => {
    const result = await getWindAtAltitudeFromMcp({
      latitude: 47.25,
      longitude: 0.98,
    });

    expect(result.profile).toHaveLength(2);
    expect(result.profile[0]?.speed_kmh).toBe(12.3);
  });

  it("calls get_wind_forecast through the MCP bridge", async () => {
    const result = await getWindForecastFromMcp({
      latitude: 47.25,
      longitude: 0.98,
      altitude_m: 500,
    });

    expect(result.forecast).toHaveLength(2);
    expect(result.forecast[0]?.timestamp).toBe("2026-03-20T15:00");
  });
});
