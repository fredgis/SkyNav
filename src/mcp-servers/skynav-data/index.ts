import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({
  name: "skynav-data",
  version: "1.0.0",
});

// ── Configuration (provided externally) ──
const CLUSTER_URL = process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"];
const DATABASE = process.env["SKYNAV_EVENTHOUSE_DATABASE"];

if (!CLUSTER_URL || !DATABASE) {
  throw new Error(
    "Missing required env vars: SKYNAV_EVENTHOUSE_CLUSTER_URL, SKYNAV_EVENTHOUSE_DATABASE"
  );
}

// Import tools
import { KqlExecutor } from "./kql-executor.js";
import {
  getFleetStatusSchema,
  getFleetStatus,
} from "./tools/get-fleet-status.js";
import {
  getBalloonDetailSchema,
  getBalloonDetail,
} from "./tools/get-balloon-detail.js";
import {
  getFlightHistorySchema,
  getFlightHistory,
} from "./tools/get-flight-history.js";
import {
  getActiveAlertsSchema,
  getActiveAlerts,
} from "./tools/get-active-alerts.js";
import {
  recommendLandingSiteSchema,
  recommendLandingSite,
} from "./tools/recommend-landing-site.js";
import { planFlightSchema, planFlight } from "./tools/plan-flight.js";
import { getNotamsSchema, getNotams } from "./tools/get-notams.js";

// Initialize KQL executor
const executor = new KqlExecutor(CLUSTER_URL, DATABASE);

// Register tools
server.tool("get_fleet_status", getFleetStatusSchema.shape, async () => {
  const result = await getFleetStatus(executor);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_balloon_detail", getBalloonDetailSchema.shape, async (input) => {
  const result = await getBalloonDetail(executor, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_flight_history", getFlightHistorySchema.shape, async (input) => {
  const result = await getFlightHistory(executor, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_active_alerts", getActiveAlertsSchema.shape, async (input) => {
  const result = await getActiveAlerts(executor, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool(
  "recommend_landing_site",
  recommendLandingSiteSchema.shape,
  async (input) => {
    const result = await recommendLandingSite(input);
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    };
  }
);

server.tool("plan_flight", planFlightSchema.shape, async (input) => {
  const result = await planFlight(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_notams", getNotamsSchema.shape, async (input) => {
  const result = await getNotams(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`skynav-data MCP server connected (${CLUSTER_URL}/${DATABASE})`);
