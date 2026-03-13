import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({
  name: "skynav-ontology",
  version: "1.0.0",
});

// ── Configuration (provided externally) ──
const API_URL = process.env["SKYNAV_ONTOLOGY_API_URL"];
const ONTOLOGY_NAME = process.env["SKYNAV_ONTOLOGY_NAME"];

if (!API_URL || !ONTOLOGY_NAME) {
  throw new Error(
    "Missing required env vars: SKYNAV_ONTOLOGY_API_URL, SKYNAV_ONTOLOGY_NAME"
  );
}

// Tools will be registered here by Phase 2 agents:
// - get_entities
// - get_entity_detail
// - get_relationships
// - search_ontology
// - check_restricted_zones

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(
  `skynav-ontology MCP server connected (${API_URL}, ontology: ${ONTOLOGY_NAME})`
);
