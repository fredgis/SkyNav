import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({
  name: "skynav-wind",
  version: "1.0.0",
});

// No config needed — uses public Open-Meteo pressure-level API

// Import tools
import {
  getCurrentWeatherSchema,
  getCurrentWeather,
} from "./tools/get-current-weather.js";
import { getWindGridSchema, getWindGrid } from "./tools/get-wind-grid.js";
import {
  getWindAtAltitudeSchema,
  getWindAtAltitude,
} from "./tools/get-wind-at-altitude.js";
import {
  getWindForecastSchema,
  getWindForecast,
} from "./tools/get-wind-forecast.js";

// Register tools
server.tool("get_current_weather", getCurrentWeatherSchema.shape, async (input) => {
  const result = await getCurrentWeather(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_wind_grid", getWindGridSchema.shape, async (input) => {
  const result = await getWindGrid(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_wind_at_altitude", getWindAtAltitudeSchema.shape, async (input) => {
  const result = await getWindAtAltitude(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

server.tool("get_wind_forecast", getWindForecastSchema.shape, async (input) => {
  const result = await getWindForecast(input);
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("skynav-wind MCP server connected (Open-Meteo pressure-level API)");
