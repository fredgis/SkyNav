import { z } from "zod";
import type { KqlExecutor } from "../kql-executor.js";
import type { BalloonTelemetry } from "./get-fleet-status.js";

export const getBalloonDetailSchema = z.object({
  balloon_id: z.string().describe("Unique balloon identifier (e.g., B-001)"),
});

export async function getBalloonDetail(
  executor: KqlExecutor,
  input: z.infer<typeof getBalloonDetailSchema>
): Promise<{ readings: BalloonTelemetry[] }> {
  const kql = `
    balloon_telemetry
    | where balloon_id == "${input.balloon_id}"
    | top 10 by timestamp desc
  `;

  const rows = await executor.query(kql);
  const readings = rows.map((row) => ({
    balloon_id: row["balloon_id"] as string,
    timestamp: row["timestamp"] as string,
    latitude: row["latitude"] as number,
    longitude: row["longitude"] as number,
    altitude_m: row["altitude_m"] as number,
    vertical_speed_ms: row["vertical_speed_ms"] as number,
    temperature_c: row["temperature_c"] as number,
    envelope_pressure_pa: row["envelope_pressure_pa"] as number,
    fuel_level_pct: row["fuel_level_pct"] as number,
    battery_voltage_v: row["battery_voltage_v"] as number,
    gps_satellites: row["gps_satellites"] as number,
    gps_hdop: row["gps_hdop"] as number,
    wind_speed_kmh: row["wind_speed_kmh"] as number,
    wind_direction_deg: row["wind_direction_deg"] as number,
  }));

  return { readings };
}
