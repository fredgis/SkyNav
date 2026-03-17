import { z } from "zod";
import type { KqlExecutor } from "../kql-executor.js";
import type { BalloonTelemetry } from "../../shared/types.js";
import { validateBalloonId } from "../kql-sanitizer.js";

export const getBalloonDetailSchema = z.object({
  balloon_id: z.string().describe("Unique balloon identifier (e.g., B-001)"),
});

export async function getBalloonDetail(
  executor: KqlExecutor,
  input: z.infer<typeof getBalloonDetailSchema>
): Promise<{ readings: BalloonTelemetry[] }> {
  const balloonId = validateBalloonId(input.balloon_id);

  const kql = `
    balloon_telemetry
    | where balloon_id == "${balloonId}"
    | top 10 by timestamp desc
  `;

  const rows = await executor.query(kql);
  const readings: BalloonTelemetry[] = rows.map((row) => ({
    balloon_id: row["balloon_id"] as string,
    timestamp: row["timestamp"] as string,
    latitude: row["latitude"] as number,
    longitude: row["longitude"] as number,
    altitude_m: row["altitude_m"] as number,
    heading_deg: row["heading_deg"] as number,
    speed_kmh: row["speed_kmh"] as number,
    wind_speed_kmh: row["wind_speed_kmh"] as number,
    wind_direction_deg: row["wind_direction_deg"] as number,
    temperature_c: row["temperature_c"] as number,
    propane_level_pct: row["propane_level_pct"] as number,
    passenger_count: row["passenger_count"] as number,
    flight_phase: row["flight_phase"] as BalloonTelemetry["flight_phase"],
    pilot_name: row["pilot_name"] as string,
    battery_pct: row["battery_pct"] as number,
  }));

  return { readings };
}
