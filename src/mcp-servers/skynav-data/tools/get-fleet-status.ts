import { z } from "zod";
import type { KqlExecutor } from "../kql-executor.js";
import type { BalloonTelemetry } from "../../shared/types.js";

export const getFleetStatusSchema = z.object({});

export async function getFleetStatus(
  executor: KqlExecutor
): Promise<{ balloons: BalloonTelemetry[] }> {
  const kql = `
    balloon_telemetry
    | summarize arg_max(timestamp, *) by balloon_id
    | order by balloon_id asc
  `;

  const rows = await executor.query(kql);
  const balloons: BalloonTelemetry[] = rows.map((row) => ({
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

  return { balloons };
}
