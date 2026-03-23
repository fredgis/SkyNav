/** get-wind-profile tool: wind speed/direction at multiple altitude levels. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { WindProfileResponse, WindLevel } from "../types.js";

interface OpenMeteoWindResponse {
  hourly: {
    time: string[];
    wind_speed_925hPa: number[];
    wind_direction_925hPa: number[];
    wind_speed_850hPa: number[];
    wind_direction_850hPa: number[];
    wind_speed_700hPa: number[];
    wind_direction_700hPa: number[];
    wind_speed_500hPa: number[];
    wind_direction_500hPa: number[];
  };
}

const PRESSURE_LEVELS: Array<{ hPa: number; altitudeM: number; speedKey: string; dirKey: string }> = [
  { hPa: 925, altitudeM: 750, speedKey: "wind_speed_925hPa", dirKey: "wind_direction_925hPa" },
  { hPa: 850, altitudeM: 1500, speedKey: "wind_speed_850hPa", dirKey: "wind_direction_850hPa" },
  { hPa: 700, altitudeM: 3000, speedKey: "wind_speed_700hPa", dirKey: "wind_direction_700hPa" },
  { hPa: 500, altitudeM: 5500, speedKey: "wind_speed_500hPa", dirKey: "wind_direction_500hPa" },
];

export function registerWindProfileTool(server: McpServer): void {
  server.tool(
    "get-wind-profile",
    "Get wind speed and direction at multiple altitude levels",
    {
      latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
      longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
    },
    async ({ latitude, longitude }) => {
      try {
        const params = PRESSURE_LEVELS
          .flatMap((l) => [l.speedKey, l.dirKey])
          .join(",");
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&hourly=${params}&forecast_hours=1&timezone=auto`;
        const data = await fetchJson<OpenMeteoWindResponse>(url);

        const hourly = data.hourly;
        if (!hourly.time.length) {
          return makeErrorResponse("UPSTREAM_ERROR", "No wind data available for the requested location");
        }

        const levels: WindLevel[] = PRESSURE_LEVELS.map((level) => {
          const speeds = hourly[level.speedKey as keyof typeof hourly] as number[];
          const dirs = hourly[level.dirKey as keyof typeof hourly] as number[];
          return {
            pressure_hpa: level.hPa,
            altitude_m: level.altitudeM,
            wind_speed_kmh: speeds[0] ?? 0,
            wind_direction_deg: dirs[0] ?? 0,
          };
        });

        const result: WindProfileResponse = { levels };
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
