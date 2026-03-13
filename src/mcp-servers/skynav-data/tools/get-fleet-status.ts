import { z } from "zod";
import type { KqlExecutor } from "../kql-executor.js";

export const getFleetStatusSchema = z.object({});

export interface BalloonTelemetry {
  balloon_id: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  altitude_m: number;
  vertical_speed_ms: number;
  temperature_c: number;
  envelope_pressure_pa: number;
  fuel_level_pct: number;
  battery_voltage_v: number;
  gps_satellites: number;
  gps_hdop: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
}

export async function getFleetStatus(
  executor: KqlExecutor
): Promise<{ balloons: BalloonTelemetry[] }> {
  const kql = `
    balloon_telemetry
    | summarize arg_max(timestamp, *) by balloon_id
    | order by balloon_id asc
  `;

  const rows = await executor.query(kql);
  const balloons = rows.map((row) => ({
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

  return { balloons };
}
