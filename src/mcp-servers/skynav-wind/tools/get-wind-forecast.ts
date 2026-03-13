import { z } from "zod";

export const getWindForecastSchema = z.object({
  latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
  altitude_m: z.number().default(500).describe("Altitude in meters (default: 500m)"),
});

export interface WindForecastPoint {
  timestamp: string;
  speed_kmh: number;
  direction_deg: number;
}

function altitudeToPressureLevel(altitude_m: number): number {
  if (altitude_m <= 200) return 1000;
  if (altitude_m <= 500) return 950;
  if (altitude_m <= 800) return 925;
  if (altitude_m <= 1200) return 850;
  return 700;
}

export async function getWindForecast(
  input: z.infer<typeof getWindForecastSchema>
): Promise<{ forecast: WindForecastPoint[] }> {
  const pressureLevel = altitudeToPressureLevel(input.altitude_m);

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${input.latitude}&longitude=${input.longitude}&hourly=windspeed_${pressureLevel}hPa,winddirection_${pressureLevel}hPa,time&models=gfs_seamless&forecast_days=1`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch wind forecast: ${response.statusText}`);
  }

  const data = (await response.json()) as {
    hourly?: {
      time: string[];
      [`windspeed_${number}hPa`]: number[];
      [`winddirection_${number}hPa`]: number[];
    };
  };

  const hourly = data.hourly;
  if (!hourly) {
    throw new Error("No hourly data in forecast response");
  }

  const windspeedKey = `windspeed_${pressureLevel}hPa` as const;
  const winddirectionKey = `winddirection_${pressureLevel}hPa` as const;

  const forecast: WindForecastPoint[] = [];
  const times = hourly.time;
  const speeds = hourly[windspeedKey];
  const directions = hourly[winddirectionKey];

  if (!times || !speeds || !directions) {
    throw new Error("Missing wind data in forecast response");
  }

  for (let i = 0; i < Math.min(24, times.length); i++) {
    const time = times[i];
    const speed = speeds[i];
    const direction = directions[i];

    if (time === undefined || speed === undefined || direction === undefined) {
      continue;
    }

    forecast.push({
      timestamp: time,
      speed_kmh: Math.round(speed * 3.6 * 10) / 10,
      direction_deg: Math.round(direction),
    });
  }

  return { forecast };
}
