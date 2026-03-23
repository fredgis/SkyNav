/** get-air-quality tool: PM2.5, PM10, and AQI at coordinates. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { AirQualityResponse } from "../types.js";

interface OpenMeteoAirQualityResponse {
  current: {
    pm2_5: number;
    pm10: number;
    european_aqi: number;
  };
}

export function registerAirQualityTool(server: McpServer): void {
  server.tool(
    "get-air-quality",
    "Get PM2.5, PM10, and AQI values for a location",
    {
      latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
      longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
    },
    async ({ latitude, longitude }) => {
      try {
        const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=pm2_5,pm10,european_aqi`;
        const data = await fetchJson<OpenMeteoAirQualityResponse>(url);

        const result: AirQualityResponse = {
          pm2_5: data.current.pm2_5,
          pm10: data.current.pm10,
          aqi: data.current.european_aqi,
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
