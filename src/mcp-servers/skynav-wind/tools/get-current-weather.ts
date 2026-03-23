import { z } from "zod";

export const getCurrentWeatherSchema = z.object({
  latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
});

export interface CurrentWeatherObservation {
  timestamp: string;
  latitude: number;
  longitude: number;
  temperature_c: number;
  humidity_pct: number;
  pressure_hpa: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
}

export async function getCurrentWeather(
  input: z.infer<typeof getCurrentWeatherSchema>,
): Promise<{ observation: CurrentWeatherObservation }> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${input.latitude}&longitude=${input.longitude}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch current weather: ${response.statusText}`);
  }

  const data = (await response.json()) as {
    latitude?: number;
    longitude?: number;
    current?: Record<string, unknown>;
  };

  const current = data.current;
  if (!current) {
    throw new Error("No current weather data in response");
  }

  const timestamp = current["time"];
  const temperature = current["temperature_2m"];
  const humidity = current["relative_humidity_2m"];
  const pressure = current["surface_pressure"];
  const windSpeed = current["wind_speed_10m"];
  const windDirection = current["wind_direction_10m"];

  if (
    typeof timestamp !== "string" ||
    typeof temperature !== "number" ||
    typeof humidity !== "number" ||
    typeof pressure !== "number" ||
    typeof windSpeed !== "number" ||
    typeof windDirection !== "number"
  ) {
    throw new Error("Missing current weather fields in response");
  }

  return {
    observation: {
      timestamp,
      latitude: typeof data.latitude === "number" ? data.latitude : input.latitude,
      longitude: typeof data.longitude === "number" ? data.longitude : input.longitude,
      temperature_c: Math.round(temperature * 10) / 10,
      humidity_pct: Math.round(humidity),
      pressure_hpa: Math.round(pressure * 10) / 10,
      wind_speed_kmh: Math.round(windSpeed * 10) / 10,
      wind_direction_deg: Math.round(windDirection),
    },
  };
}
