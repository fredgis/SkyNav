import { Router, type Request, type Response } from "express";
import { DefaultAzureCredential } from "@azure/identity";

export const telemetryRouter = Router();

// ── Kusto REST client (lightweight — no extra packages needed) ──────────────

const KUSTO_SCOPE = "https://kusto.kusto.windows.net/.default";
const credential = new DefaultAzureCredential();

interface KustoColumn {
  ColumnName: string;
  DataType: string;
}

interface KustoTable {
  TableName: string;
  Columns: KustoColumn[];
  Rows: unknown[][];
}

interface KustoResponse {
  Tables: KustoTable[];
}

/**
 * Execute a KQL query against the Fabric Eventhouse via Kusto REST API.
 * Uses DefaultAzureCredential (Managed Identity on App Service, Azure CLI locally).
 */
async function executeKql(query: string): Promise<Record<string, unknown>[]> {
  const clusterUrl = process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"];
  const database = process.env["SKYNAV_EVENTHOUSE_DATABASE"];

  if (!clusterUrl || !database) {
    throw new Error(
      "SKYNAV_EVENTHOUSE_CLUSTER_URL and SKYNAV_EVENTHOUSE_DATABASE must be set"
    );
  }

  const tokenResponse = await credential.getToken(KUSTO_SCOPE);
  if (!tokenResponse?.token) {
    throw new Error("Failed to acquire token for Kusto");
  }

  const response = await fetch(`${clusterUrl}/v1/rest/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenResponse.token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ db: database, csl: query }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Kusto query failed: HTTP ${response.status} — ${body.slice(0, 200)}`);
  }

  const result = (await response.json()) as KustoResponse;
  const table = result.Tables?.[0];
  if (!table) return [];

  // Map rows to objects using column names
  const columns = table.Columns.map((c) => c.ColumnName);
  return table.Rows.map((row) => {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < columns.length; i++) {
      obj[columns[i]!] = row[i];
    }
    return obj;
  });
}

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
                flight_phase, pilot_name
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
                flight_phase, pilot_name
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
