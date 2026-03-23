import { z } from "zod";

export const recommendLandingSiteSchema = z.object({
  latitude: z.number().min(-90).max(90).describe("Current latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Current longitude in decimal degrees"),
  altitude_m: z.number().min(0).describe("Current altitude in meters"),
  wind_speed_kmh: z.number().min(0).describe("Current wind speed in km/h"),
});

export interface LandingSiteRecommendation {
  site_id: string;
  name: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  safety_score: number;
  wind_compatibility: "SAFE" | "CAUTION" | "UNSAFE";
  surface_type: string;
}

function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export async function recommendLandingSite(
  input: z.infer<typeof recommendLandingSiteSchema>
): Promise<{ sites: LandingSiteRecommendation[] }> {
  // Mock implementation - in production would query ontology Site entities
  const mockSites = [
    {
      site_id: "S-001",
      name: "Meadowlands Park",
      latitude: input.latitude + 0.05,
      longitude: input.longitude + 0.02,
      surface_type: "grass",
    },
    {
      site_id: "S-002",
      name: "Valley Fields",
      latitude: input.latitude - 0.03,
      longitude: input.longitude + 0.04,
      surface_type: "grass",
    },
  ];

  const sites: LandingSiteRecommendation[] = mockSites.map((site) => {
    const distance = haversineDistance(
      input.latitude,
      input.longitude,
      site.latitude,
      site.longitude
    );

    let windCompatibility: "SAFE" | "CAUTION" | "UNSAFE";
    if (input.wind_speed_kmh < 15) {
      windCompatibility = "SAFE";
    } else if (input.wind_speed_kmh < 25) {
      windCompatibility = "CAUTION";
    } else {
      windCompatibility = "UNSAFE";
    }

    const safetyScore = Math.max(
      0,
      100 - distance * 10 - (input.wind_speed_kmh > 15 ? 20 : 0)
    );

    return {
      ...site,
      distance_km: Math.round(distance * 10) / 10,
      safety_score: Math.round(safetyScore),
      wind_compatibility: windCompatibility,
    };
  });

  sites.sort((a, b) => b.safety_score - a.safety_score);

  return { sites };
}
