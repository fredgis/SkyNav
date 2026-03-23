import { z } from "zod";

export const planFlightSchema = z.object({
  departure_location: z.string().describe("Departure location name or address"),
  passenger_count: z.number().min(1).max(8).describe("Number of passengers"),
  preferred_date: z.string().describe("Preferred flight date (ISO 8601)"),
});

export interface FlightPlan {
  departure_location: string;
  departure_coords: { latitude: number; longitude: number };
  passenger_count: number;
  preferred_date: string;
  flyability_score: number;
  weather_summary: string;
  wind_summary: string;
  available_balloons: string[];
  available_pilots: string[];
  notam_warnings: number;
  recommendations: string[];
}

export async function planFlight(
  input: z.infer<typeof planFlightSchema>
): Promise<{ plan: FlightPlan }> {
  // Mock implementation - in production would orchestrate:
  // - Geocoding via Nominatim
  // - Weather via Open-Meteo
  // - Wind via wind tools
  // - Ontology query for available balloons/pilots
  // - NOTAM check

  const mockCoords = { latitude: 37.7749, longitude: -122.4194 };

  // Mock flyability calculation
  const weatherScore = 75; // Mock weather conditions
  const windScore = 80; // Mock wind conditions
  const availabilityScore = 90; // Mock balloon/pilot availability
  const notamScore = 100; // No NOTAMs

  const flyabilityScore = Math.round(
    (weatherScore + windScore + availabilityScore + notamScore) / 4
  );

  const plan: FlightPlan = {
    departure_location: input.departure_location,
    departure_coords: mockCoords,
    passenger_count: input.passenger_count,
    preferred_date: input.preferred_date,
    flyability_score: flyabilityScore,
    weather_summary: "Clear skies, temperature 22°C, visibility 10km",
    wind_summary: "Light winds 5-10 km/h from NW, suitable for ballooning",
    available_balloons: ["B-001", "B-003"],
    available_pilots: ["P-101", "P-102"],
    notam_warnings: 0,
    recommendations: [
      "Optimal launch window: 06:30-07:30 local time",
      "Expected flight duration: 60-90 minutes",
      "Landing sites within 15km radius available",
    ],
  };

  return { plan };
}
