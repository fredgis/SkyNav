import { z } from "zod";

export const getNotamsSchema = z.object({
  bbox: z
    .object({
      north: z.number().min(-90).max(90).describe("Northern boundary latitude"),
      south: z.number().min(-90).max(90).describe("Southern boundary latitude"),
      east: z.number().min(-180).max(180).describe("Eastern boundary longitude"),
      west: z.number().min(-180).max(180).describe("Western boundary longitude"),
    })
    .describe("Bounding box for NOTAM search"),
  altitude_m: z
    .number()
    .min(0)
    .optional()
    .describe("Optional altitude filter in meters"),
});

export interface Notam {
  id: string;
  text: string;
  effective_start: string;
  effective_end: string;
  area_geojson: {
    type: "Polygon";
    coordinates: number[][][];
  };
}

export async function getNotams(
  input: z.infer<typeof getNotamsSchema>
): Promise<{ notams: Notam[] }> {
  // Mock implementation - in production would query FAA NOTAM API
  const mockNotams: Notam[] = [
    {
      id: "NOTAM-2024-001",
      text: "AIRSPACE RESTRICTION: Temporary flight restriction for special event",
      effective_start: "2024-06-15T06:00:00Z",
      effective_end: "2024-06-15T18:00:00Z",
      area_geojson: {
        type: "Polygon",
        coordinates: [
          [
            [input.bbox.west, input.bbox.south],
            [input.bbox.east, input.bbox.south],
            [input.bbox.east, input.bbox.north],
            [input.bbox.west, input.bbox.north],
            [input.bbox.west, input.bbox.south],
          ],
        ],
      },
    },
  ];

  return { notams: mockNotams };
}
