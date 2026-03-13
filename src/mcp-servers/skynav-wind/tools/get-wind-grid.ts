import { z } from "zod";

export const getWindGridSchema = z.object({
  bbox: z.object({
    north: z.number().min(-90).max(90).describe("Northern boundary latitude"),
    south: z.number().min(-90).max(90).describe("Southern boundary latitude"),
    east: z.number().min(-180).max(180).describe("Eastern boundary longitude"),
    west: z.number().min(-180).max(180).describe("Western boundary longitude"),
  }),
  altitude_m: z.number().default(500).describe("Altitude in meters (default: 500m)"),
  resolution: z
    .number()
    .default(0.25)
    .describe("Grid resolution in degrees (default: 0.25)"),
});

export interface WindVector {
  lat: number;
  lon: number;
  u: number; // East-west component (m/s)
  v: number; // North-south component (m/s)
  speed_kmh: number;
  direction_deg: number;
}

function altitudeToPressureLevel(altitude_m: number): number {
  // Approximate mapping of altitude to pressure level
  if (altitude_m <= 200) return 1000;
  if (altitude_m <= 500) return 950;
  if (altitude_m <= 800) return 925;
  if (altitude_m <= 1200) return 850;
  return 700;
}

export async function getWindGrid(
  input: z.infer<typeof getWindGridSchema>
): Promise<{ vectors: WindVector[] }> {
  const pressureLevel = altitudeToPressureLevel(input.altitude_m);
  const vectors: WindVector[] = [];

  // Generate grid points
  const latStep = input.resolution;
  const lonStep = input.resolution;

  for (let lat = input.bbox.south; lat <= input.bbox.north; lat += latStep) {
    for (let lon = input.bbox.west; lon <= input.bbox.east; lon += lonStep) {
      // Fetch wind data from Open-Meteo
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=windspeed_${pressureLevel}hPa,winddirection_${pressureLevel}hPa&models=gfs_seamless&forecast_days=1`;

      const response = await fetch(url);
      if (!response.ok) continue;

      const data = (await response.json()) as {
        hourly?: {
          [`windspeed_${number}hPa`]: number[];
          [`winddirection_${number}hPa`]: number[];
        };
      };

      const hourly = data.hourly;
      if (!hourly) continue;

      const windspeedKey = `windspeed_${pressureLevel}hPa` as const;
      const winddirectionKey = `winddirection_${pressureLevel}hPa` as const;

      const speed = hourly[windspeedKey]?.[0] ?? 0;
      const direction = hourly[winddirectionKey]?.[0] ?? 0;

      // Convert speed from m/s to km/h
      const speed_kmh = speed * 3.6;

      // Calculate u and v components
      const directionRad = ((direction - 180) * Math.PI) / 180;
      const u = speed * Math.sin(directionRad);
      const v = speed * Math.cos(directionRad);

      vectors.push({
        lat: Math.round(lat * 1000) / 1000,
        lon: Math.round(lon * 1000) / 1000,
        u: Math.round(u * 100) / 100,
        v: Math.round(v * 100) / 100,
        speed_kmh: Math.round(speed_kmh * 10) / 10,
        direction_deg: Math.round(direction),
      });
    }
  }

  return { vectors };
}
