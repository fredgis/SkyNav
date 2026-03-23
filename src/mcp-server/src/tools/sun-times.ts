/** get-sun-times tool: dawn, sunrise, solar noon, sunset, dusk times. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { SunTimesResponse } from "../types.js";

interface SunriseSunsetApiResponse {
  results: {
    sunrise: string;
    sunset: string;
    solar_noon: string;
    civil_twilight_begin: string;
    civil_twilight_end: string;
  };
  status: string;
}

export function registerSunTimesTool(server: McpServer): void {
  server.tool(
    "get-sun-times",
    "Get dawn, sunrise, solar noon, sunset, and dusk times for a location",
    {
      latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
      longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
      date: z.string().optional().describe("Date for sun times in ISO 8601 format (defaults to today)"),
    },
    async ({ latitude, longitude, date }) => {
      try {
        const dateParam = date ?? new Date().toISOString().split("T")[0]!;
        const url = `https://api.sunrise-sunset.org/json?lat=${latitude}&lng=${longitude}&date=${dateParam}&formatted=0`;
        const data = await fetchJson<SunriseSunsetApiResponse>(url);

        if (data.status !== "OK") {
          return makeErrorResponse("UPSTREAM_ERROR", `Sunrise-sunset API returned status: ${data.status}`);
        }

        const result: SunTimesResponse = {
          dawn: data.results.civil_twilight_begin,
          sunrise: data.results.sunrise,
          solarNoon: data.results.solar_noon,
          sunset: data.results.sunset,
          dusk: data.results.civil_twilight_end,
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
