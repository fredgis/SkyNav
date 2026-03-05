/** get-notams tool: active aviation notices for a geographic area. */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchJson, ApiError } from "../http-client.js";
import { makeErrorResponse } from "../errors.js";
import type { NotamResponse, Notam } from "../types.js";

interface FaaNotamItem {
  properties: {
    coreNOTAMData: {
      notam: {
        id: string;
        text: string;
        effectiveStart: string;
        effectiveEnd: string;
        location: string;
      };
      notamTranslation?: Array<{ simpleText: string }>;
    };
  };
}

interface FaaNotamResponse {
  items: FaaNotamItem[];
  totalCount: number;
}

/** Haversine distance in km between two points. */
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function registerNotamsTool(server: McpServer): void {
  server.tool(
    "get-notams",
    "Get active aviation notices (NOTAMs) for a geographic area and date range",
    {
      minLatitude: z.number().min(-90).max(90).describe("Southern bound of the bounding box"),
      maxLatitude: z.number().min(-90).max(90).describe("Northern bound of the bounding box"),
      minLongitude: z.number().min(-180).max(180).describe("Western bound of the bounding box"),
      maxLongitude: z.number().min(-180).max(180).describe("Eastern bound of the bounding box"),
      startDate: z.string().describe("Start of the effective date range (ISO 8601)"),
      endDate: z.string().describe("End of the effective date range (ISO 8601)"),
      minAltitudeFt: z.number().min(0).optional().describe("Minimum affected altitude in feet"),
      maxAltitudeFt: z.number().optional().describe("Maximum affected altitude in feet"),
    },
    async ({ minLatitude, maxLatitude, minLongitude, maxLongitude, startDate, endDate }) => {
      // Cross-field validation
      if (maxLatitude <= minLatitude) {
        return makeErrorResponse("VALIDATION_ERROR", "maxLatitude must be greater than minLatitude");
      }
      if (maxLongitude <= minLongitude) {
        return makeErrorResponse("VALIDATION_ERROR", "maxLongitude must be greater than minLongitude");
      }

      // Bounding box diagonal < 500 km
      const diagonal = haversineKm(minLatitude, minLongitude, maxLatitude, maxLongitude);
      if (diagonal > 500) {
        return makeErrorResponse("VALIDATION_ERROR", `Bounding box diagonal (${Math.round(diagonal)} km) exceeds 500 km limit`);
      }

      const apiKey = process.env["SKYNAV_FAA_API_KEY"];
      if (!apiKey) {
        return makeErrorResponse("MISSING_CREDENTIAL", "SKYNAV_FAA_API_KEY environment variable is not set");
      }

      try {
        const centerLat = (minLatitude + maxLatitude) / 2;
        const centerLon = (minLongitude + maxLongitude) / 2;
        const radiusNm = Math.round((diagonal / 2) * 0.539957); // km to nautical miles

        const url = `https://external-api.faa.gov/notamapi/v1/notams?locationLatitude=${centerLat}&locationLongitude=${centerLon}&locationRadius=${radiusNm}&startDate=${startDate}&endDate=${endDate}`;
        const data = await fetchJson<FaaNotamResponse>(url, {
          headers: { client_id: apiKey },
        });

        const notams: Notam[] = data.items.map((item) => {
          const notam = item.properties.coreNOTAMData.notam;
          const translation = item.properties.coreNOTAMData.notamTranslation;
          return {
            id: notam.id,
            text: translation?.[0]?.simpleText ?? notam.text,
            effectiveStart: notam.effectiveStart,
            effectiveEnd: notam.effectiveEnd,
            altitudeLowerFt: null,
            altitudeUpperFt: null,
            location: notam.location,
          };
        });

        const result: NotamResponse = { notams };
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
