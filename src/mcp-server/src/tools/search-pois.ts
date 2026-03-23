/** search-pois tool: nearby points of interest via Overpass API. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { SearchPoisResponse, PointOfInterest } from "../types.js";

interface OverpassElement {
  type: string;
  id: number;
  lat: number;
  lon: number;
  tags?: {
    name?: string;
    amenity?: string;
    leisure?: string;
  };
}

interface OverpassResponse {
  elements: OverpassElement[];
}

/** Haversine distance in meters between two points. */
function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function registerSearchPoisTool(server: McpServer): void {
  server.tool(
    "search-pois",
    "Search for nearby points of interest by amenity or leisure type",
    {
      latitude: z.number().min(-90).max(90).describe("Search center latitude"),
      longitude: z.number().min(-180).max(180).describe("Search center longitude"),
      radiusMeters: z.number().min(100).max(50000).default(5000).describe("Search radius in meters"),
      tag: z.string().min(1).describe("OSM amenity or leisure tag to filter (e.g., 'park', 'helipad')"),
    },
    async ({ latitude, longitude, radiusMeters, tag }) => {
      try {
        const query = `[out:json][timeout:10];(node["amenity"="${tag}"](around:${radiusMeters},${latitude},${longitude});node["leisure"="${tag}"](around:${radiusMeters},${latitude},${longitude}););out body;`;
        const url = "https://overpass-api.de/api/interpreter";
        const data = await fetchJson<OverpassResponse>(url, {
          method: "POST",
          body: `data=${encodeURIComponent(query)}`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });

        const pois: PointOfInterest[] = data.elements.map((el) => ({
          name: el.tags?.name ?? "",
          type: el.tags?.amenity ?? el.tags?.leisure ?? tag,
          latitude: el.lat,
          longitude: el.lon,
          distance_m: Math.round(haversineM(latitude, longitude, el.lat, el.lon)),
        }));

        // Sort by distance
        pois.sort((a, b) => a.distance_m - b.distance_m);

        const result: SearchPoisResponse = { pois };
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
