/** get-elevation tool: terrain height at coordinates. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { ElevationResponse } from "../types.js";

interface OpenElevationResponse {
  results: Array<{
    latitude: number;
    longitude: number;
    elevation: number;
  }>;
}

export function registerElevationTool(server: McpServer): void {
  server.tool(
    "get-elevation",
    "Get terrain elevation in meters at a geographic point",
    {
      latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
      longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
    },
    async ({ latitude, longitude }) => {
      try {
        const url = `https://api.open-elevation.com/api/v1/lookup?locations=${latitude},${longitude}`;
        const data = await fetchJson<OpenElevationResponse>(url);

        const point = data.results[0];
        if (!point) {
          return makeErrorResponse("UPSTREAM_ERROR", "No elevation data returned");
        }

        const result: ElevationResponse = {
          elevation_m: point.elevation,
          latitude: point.latitude,
          longitude: point.longitude,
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
