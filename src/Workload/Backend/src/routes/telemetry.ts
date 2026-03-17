import { Router, type Request, type Response } from "express";
import { executeKql } from "../lib/kql-client.js";

export const telemetryRouter = Router();

// ── Routes ──────────────────────────────────────────────────────────────────

/**
 * GET /api/telemetry/fleet
 * Returns the latest telemetry for every balloon in the fleet.
 */
telemetryRouter.get("/fleet", async (_req: Request, res: Response) => {
  try {
    const balloons = await executeKql(`
      balloon_telemetry
      | summarize arg_max(timestamp, *) by balloon_id
      | project balloon_id, timestamp, latitude, longitude, altitude_m,
                heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg,
                temperature_c, propane_level_pct, passenger_count,
                flight_phase, pilot_name, battery_pct
      | order by balloon_id asc
    `);

    res.json({ balloons });
  } catch (error) {
    console.error("KQL fleet query failed:", error);
    res.status(500).json({
      error: "Failed to fetch fleet telemetry",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

/**
 * GET /api/telemetry/balloon/:balloonId
 * Returns the last 100 telemetry records for a specific balloon.
 */
telemetryRouter.get("/balloon/:balloonId", async (req: Request, res: Response) => {
  const balloonId = req.params["balloonId"];

  // Validate balloon_id to prevent KQL injection
  if (!balloonId || !/^[A-Za-z0-9_-]+$/.test(balloonId)) {
    res.status(400).json({ error: "Invalid balloon_id format" });
    return;
  }

  try {
    const records = await executeKql(`
      balloon_telemetry
      | where balloon_id == "${balloonId}"
      | order by timestamp desc
      | take 100
      | project balloon_id, timestamp, latitude, longitude, altitude_m,
                heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg,
                temperature_c, propane_level_pct, passenger_count,
                flight_phase, pilot_name, battery_pct
    `);

    res.json({ records });
  } catch (error) {
    console.error(`KQL balloon query failed for ${balloonId}:`, error);
    res.status(500).json({
      error: "Failed to fetch balloon telemetry",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});
