import { z } from "zod";
import type { FabricIqClient } from "../fabric-iq-client.js";

export const checkRestrictedZonesSchema = z.object({
  route_geojson: z.object({
    type: z.literal("LineString").describe("GeoJSON type must be LineString"),
    coordinates: z
      .array(z.array(z.number()))
      .describe("Array of [longitude, latitude] pairs"),
  }),
  altitude_m: z.number().min(0).describe("Flight altitude in meters"),
});

export interface RestrictedZone {
  zone_id: string;
  name: string;
  zone_type: string;
  min_altitude_m: number;
  max_altitude_m: number;
  geometry: {
    type: string;
    coordinates: number[][][];
  };
}

function pointInPolygon(
  point: [number, number],
  polygon: number[][]
): boolean {
  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]?.[0] ?? 0;
    const yi = polygon[i]?.[1] ?? 0;
    const xj = polygon[j]?.[0] ?? 0;
    const yj = polygon[j]?.[1] ?? 0;

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

export async function checkRestrictedZones(
  client: FabricIqClient,
  input: z.infer<typeof checkRestrictedZonesSchema>
): Promise<{ status: "CLEAR" | "VIOLATION"; violations: RestrictedZone[] }> {
  // Query ontology for RestrictedZone entities
  const entities = await client.getEntities("RestrictedZone");

  const violations: RestrictedZone[] = [];

  // Check each coordinate in the route against restricted zones
  for (const coord of input.route_geojson.coordinates) {
    const lon = coord[0];
    const lat = coord[1];

    if (lon === undefined || lat === undefined) continue;

    for (const entity of entities) {
      const zone = entity as Record<string, unknown>;
      const minAlt = (zone["min_altitude_m"] as number) ?? 0;
      const maxAlt = (zone["max_altitude_m"] as number) ?? 99999;

      // Check altitude overlap
      if (input.altitude_m >= minAlt && input.altitude_m <= maxAlt) {
        // Check spatial overlap
        const geometry = zone["geometry"] as {
          type: string;
          coordinates: number[][][];
        };
        if (geometry?.type === "Polygon") {
          const polygon = geometry.coordinates[0];
          if (polygon && pointInPolygon([lon, lat], polygon)) {
            const restrictedZone: RestrictedZone = {
              zone_id: zone["zone_id"] as string,
              name: zone["name"] as string,
              zone_type: zone["zone_type"] as string,
              min_altitude_m: minAlt,
              max_altitude_m: maxAlt,
              geometry: geometry,
            };

            // Avoid duplicates
            if (!violations.find((v) => v.zone_id === restrictedZone.zone_id)) {
              violations.push(restrictedZone);
            }
          }
        }
      }
    }
  }

  return {
    status: violations.length > 0 ? "VIOLATION" : "CLEAR",
    violations,
  };
}
