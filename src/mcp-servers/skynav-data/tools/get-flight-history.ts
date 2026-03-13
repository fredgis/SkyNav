import { z } from "zod";
import type { KqlExecutor } from "../kql-executor.js";
import { validateBalloonId, validatePositiveNumber } from "../kql-sanitizer.js";

export const getFlightHistorySchema = z.object({
  balloon_id: z.string().describe("Unique balloon identifier (e.g., B-001)"),
  hours: z.number().default(2).describe("Number of hours of history to retrieve"),
});

export interface Position {
  lat: number;
  lon: number;
  altitude_m: number;
  timestamp: string;
}

export async function getFlightHistory(
  executor: KqlExecutor,
  input: z.infer<typeof getFlightHistorySchema>
): Promise<{ positions: Position[] }> {
  const balloonId = validateBalloonId(input.balloon_id);
  const hours = validatePositiveNumber(input.hours, "hours");

  const kql = `
    balloon_telemetry
    | where balloon_id == "${balloonId}"
    | where timestamp > ago(${hours}h)
    | project latitude, longitude, altitude_m, timestamp
    | order by timestamp asc
  `;

  const rows = await executor.query(kql);
  const positions = rows.map((row) => ({
    lat: row["latitude"] as number,
    lon: row["longitude"] as number,
    altitude_m: row["altitude_m"] as number,
    timestamp: row["timestamp"] as string,
  }));

  return { positions };
}
