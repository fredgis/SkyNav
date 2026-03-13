import { z } from "zod";

export const getWindAtAltitudeSchema = z.object({
  latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
});

export interface WindProfile {
  altitude_m: number;
  pressure_hpa: number;
  speed_kmh: number;
  direction_deg: number;
}

const ALTITUDE_LEVELS = [
  { altitude_m: 200, pressure_hpa: 1000 },
  { altitude_m: 500, pressure_hpa: 950 },
  { altitude_m: 800, pressure_hpa: 925 },
  { altitude_m: 1200, pressure_hpa: 850 },
];

export async function getWindAtAltitude(
  input: z.infer<typeof getWindAtAltitudeSchema>
): Promise<{ profile: WindProfile[] }> {
  const profile: WindProfile[] = [];

  for (const level of ALTITUDE_LEVELS) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${input.latitude}&longitude=${input.longitude}&hourly=windspeed_${level.pressure_hpa}hPa,winddirection_${level.pressure_hpa}hPa&models=gfs_seamless&forecast_days=1`;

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

    const windspeedKey = `windspeed_${level.pressure_hpa}hPa` as const;
    const winddirectionKey = `winddirection_${level.pressure_hpa}hPa` as const;

    const speed = hourly[windspeedKey]?.[0] ?? 0;
    const direction = hourly[winddirectionKey]?.[0] ?? 0;

    profile.push({
      altitude_m: level.altitude_m,
      pressure_hpa: level.pressure_hpa,
      speed_kmh: Math.round(speed * 3.6 * 10) / 10,
      direction_deg: Math.round(direction),
    });
  }

  return { profile };
}
