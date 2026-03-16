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

// Import tools
import { FabricIqClient } from "./fabric-iq-client.js";
import { getEntitiesSchema, getEntities } from "./tools/get-entities.js";
import {
  getEntityDetailSchema,
  getEntityDetail,
} from "./tools/get-entity-detail.js";
import {
  getRelationshipsSchema,
  getRelationships,
} from "./tools/get-relationships.js";
import {
  searchOntologySchema,
  searchOntology,
} from "./tools/search-ontology.js";
import {
  checkRestrictedZonesSchema,
  checkRestrictedZones,
} from "./tools/check-restricted-zones.js";

// Initialize Fabric IQ client
const client = new FabricIqClient(API_URL, ONTOLOGY_NAME);

// Register tools
server.tool("get_entities", getEntitiesSchema.shape, async (input) => {
  const result = await getEntities(client, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_entity_detail", getEntityDetailSchema.shape, async (input) => {
  const result = await getEntityDetail(client, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_relationships", getRelationshipsSchema.shape, async (input) => {
  const result = await getRelationships(client, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("search_ontology", searchOntologySchema.shape, async (input) => {
  const result = await searchOntology(client, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("check_restricted_zones", checkRestrictedZonesSchema.shape, async (input) => {
  const result = await checkRestrictedZones(client, input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(
  `skynav-ontology MCP server connected (${API_URL}, ontology: ${ONTOLOGY_NAME})`
);
