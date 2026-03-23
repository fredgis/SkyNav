/** SkyNav MCP Server entry point. */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerWeatherTool } from "./tools/weather.js";
import { registerWindProfileTool } from "./tools/wind-profile.js";
import { registerElevationTool } from "./tools/elevation.js";
import { registerNotamsTool } from "./tools/notams.js";
import { registerGeocodeTool } from "./tools/geocode.js";
import { registerSearchPoisTool } from "./tools/search-pois.js";
import { registerSunTimesTool } from "./tools/sun-times.js";
import { registerAirQualityTool } from "./tools/air-quality.js";

export function createServer(): McpServer {
  const server = new McpServer({
    name: "skynav-mcp",
    version: "1.0.0",
  });

  registerWeatherTool(server);
  registerWindProfileTool(server);
  registerElevationTool(server);
  registerNotamsTool(server);
  registerGeocodeTool(server);
  registerSearchPoisTool(server);
  registerSunTimesTool(server);
  registerAirQualityTool(server);

  return server;
}

// Start server when run directly
const isMain = process.argv[1]?.endsWith("index.js");
if (isMain) {
  const server = createServer();
  const transport = new StdioServerTransport();
  void server.connect(transport);
}
