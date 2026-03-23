/** get-weather tool: current conditions and 24-hour hourly forecast. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { WeatherResponse, HourlyForecast } from "../types.js";

interface OpenMeteoWeatherResponse {
  current: {
    temperature_2m: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    precipitation: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    wind_speed_10m: number[];
    wind_direction_10m: number[];
    precipitation_probability: number[];
  };
}

export function registerWeatherTool(server: McpServer): void {
  server.tool(
    "get-weather",
    "Get current weather conditions and 24-hour forecast for a location",
    {
      latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
      longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
    },
    async ({ latitude, longitude }) => {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation_probability&forecast_hours=24&timezone=auto`;
        const data = await fetchJson<OpenMeteoWeatherResponse>(url);

        const hourly: HourlyForecast[] = data.hourly.time.map((time, i) => ({
          time,
          temperature_c: data.hourly.temperature_2m[i] ?? 0,
          wind_speed_kmh: data.hourly.wind_speed_10m[i] ?? 0,
          wind_direction_deg: data.hourly.wind_direction_10m[i] ?? 0,
          precipitation_probability_pct: data.hourly.precipitation_probability[i] ?? 0,
        }));

        const result: WeatherResponse = {
          current: {
            temperature_c: data.current.temperature_2m,
            wind_speed_kmh: data.current.wind_speed_10m,
            wind_direction_deg: data.current.wind_direction_10m,
            precipitation_mm: data.current.precipitation,
          },
          hourly,
        };

        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      } catch (err) {
        if (err instanceof ApiError) {
          return makeErrorResponse(err.code, err.message, err.status);
        }
        return makeErrorResponse("NETWORK_ERROR", `Unexpected error: ${String(err)}`);
      }
    },
  );
}
