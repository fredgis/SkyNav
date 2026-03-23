/** Shared TypeScript interfaces for all 8 MCP tool responses. */

export interface HourlyForecast {
  time: string;
  temperature_c: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
  precipitation_probability_pct: number;
}

export interface WeatherResponse {
  current: {
    temperature_c: number;
    wind_speed_kmh: number;
    wind_direction_deg: number;
    precipitation_mm: number;
  };
  hourly: HourlyForecast[];
}

export interface WindLevel {
  pressure_hpa: number;
  altitude_m: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
}

export interface WindProfileResponse {
  levels: WindLevel[];
}

export interface Notam {
  id: string;
  text: string;
  effectiveStart: string;
  effectiveEnd: string;
  altitudeLowerFt: number | null;
  altitudeUpperFt: number | null;
  location: string;
}

export interface NotamResponse {
  notams: Notam[];
}

export interface GeocodeResponse {
  latitude: number;
  longitude: number;
  displayName: string;
}

export interface ElevationResponse {
  elevation_m: number;
  latitude: number;
  longitude: number;
}

export interface SunTimesResponse {
  dawn: string;
  sunrise: string;
  solarNoon: string;
  sunset: string;
  dusk: string;
}

export interface AirQualityResponse {
  pm2_5: number;
  pm10: number;
  aqi: number;
}

export interface PointOfInterest {
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  distance_m: number;
}

export interface SearchPoisResponse {
  pois: PointOfInterest[];
}

export interface ToolError {
  error: {
    code:
      | "VALIDATION_ERROR"
      | "UPSTREAM_ERROR"
      | "NETWORK_ERROR"
      | "INVALID_RESPONSE"
      | "MISSING_CREDENTIAL";
    message: string;
    status?: number;
  };
}
