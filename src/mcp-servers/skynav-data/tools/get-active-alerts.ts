import { z } from "zod";
import type { KqlExecutor } from "../kql-executor.js";
import { validateBalloonId } from "../kql-sanitizer.js";

export const getActiveAlertsSchema = z.object({
  balloon_id: z
    .string()
    .optional()
    .describe("Optional balloon identifier to filter alerts"),
});

export interface FlightAlert {
  alert_id: string;
  balloon_id: string;
  severity: string;
  alert_type: string;
  message: string;
  timestamp: string;
  acknowledged: boolean;
}

export async function getActiveAlerts(
  executor: KqlExecutor,
  input: z.infer<typeof getActiveAlertsSchema>
): Promise<{ alerts: FlightAlert[] }> {
  const balloonFilter = input.balloon_id
    ? `| where balloon_id == "${validateBalloonId(input.balloon_id)}"`
    : "";

  const kql = `
    flight_alerts
    | where severity in ("warning", "critical")
    ${balloonFilter}
    | order by timestamp desc
  `;

  const rows = await executor.query(kql);
  const alerts = rows.map((row) => ({
    alert_id: row["alert_id"] as string,
    balloon_id: row["balloon_id"] as string,
    severity: row["severity"] as string,
    alert_type: row["alert_type"] as string,
    message: row["message"] as string,
    timestamp: row["timestamp"] as string,
    acknowledged: row["acknowledged"] as boolean,
  }));

  return { alerts };
}
