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

// Tools will be registered here by Phase 2 agents:
// - get_fleet_status
// - get_balloon_detail
// - get_flight_history
// - get_active_alerts
// - recommend_landing_site
// - plan_flight
// - get_notams

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`skynav-data MCP server connected (${CLUSTER_URL}/${DATABASE})`);
