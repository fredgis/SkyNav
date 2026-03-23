/**
 * Shared KQL (Kusto REST API) client.
 * Used by both the Express telemetry routes and the SkyNavAgent tool calls.
 */

import { DefaultAzureCredential } from "@azure/identity";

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
export async function executeKql(query: string): Promise<Record<string, unknown>[]> {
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

  const columns = table.Columns.map((c) => c.ColumnName);
  return table.Rows.map((row) => {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < columns.length; i++) {
      obj[columns[i]!] = row[i];
    }
    return obj;
  });
}
