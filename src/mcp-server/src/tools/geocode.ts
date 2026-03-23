/** geocode tool: forward/reverse geocoding via Nominatim. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { GeocodeResponse } from "../types.js";

interface NominatimSearchResult {
  lat: string;
  lon: string;
  display_name: string;
}

interface NominatimReverseResult {
  lat: string;
  lon: string;
  display_name: string;
}

export function registerGeocodeTool(server: McpServer): void {
  server.tool(
    "geocode",
    "Resolve a place name to coordinates (forward) or coordinates to an address (reverse)",
    {
      mode: z.enum(["forward", "reverse"]).describe("Geocoding direction: forward (name → coords) or reverse (coords → name)"),
      query: z.string().optional().describe("Place name for forward geocoding"),
      latitude: z.number().min(-90).max(90).optional().describe("Latitude for reverse geocoding"),
      longitude: z.number().min(-180).max(180).optional().describe("Longitude for reverse geocoding"),
    },
    async ({ mode, query, latitude, longitude }) => {
      // Cross-field validation
      if (mode === "forward" && !query) {
        return makeErrorResponse("VALIDATION_ERROR", "query is required for forward geocoding");
      }
      if (mode === "reverse" && (latitude === undefined || longitude === undefined)) {
        return makeErrorResponse("VALIDATION_ERROR", "latitude and longitude are required for reverse geocoding");
      }

      try {
        if (mode === "forward") {
          const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query!)}&format=jsonv2&limit=1`;
          const data = await fetchJson<NominatimSearchResult[]>(url);

          if (!data.length) {
            return makeErrorResponse("UPSTREAM_ERROR", `No results found for "${query}"`);
          }

          const result: GeocodeResponse = {
            latitude: parseFloat(data[0]!.lat),
            longitude: parseFloat(data[0]!.lon),
            displayName: data[0]!.display_name,
          };
          return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
        } else {
          const url = `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=jsonv2`;
          const data = await fetchJson<NominatimReverseResult>(url);

          const result: GeocodeResponse = {
            latitude: parseFloat(data.lat),
            longitude: parseFloat(data.lon),
            displayName: data.display_name,
          };
          return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
        }
      } catch (err) {
        if (err instanceof ApiError) {
          return makeErrorResponse(err.code, err.message, err.status);
        }
        return makeErrorResponse("NETWORK_ERROR", `Unexpected error: ${String(err)}`);
      }
    },
  );
}
