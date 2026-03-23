import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const MCP_PROTOCOL_VERSION = "2024-11-05";
const MCP_TIMEOUT_MS = 10_000;

type WindMcpToolName =
  | "get_current_weather"
  | "get_wind_at_altitude"
  | "get_wind_forecast";

interface McpResponse {
  jsonrpc?: string;
  id?: number;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
}

interface McpToolTextContent {
  type: "text";
  text: string;
}

interface McpToolCallResult {
  content?: McpToolTextContent[];
  isError?: boolean;
}

export interface ExternalWeatherObservation {
  timestamp: string;
  latitude: number;
  longitude: number;
  temperature_c: number;
  humidity_pct: number;
  pressure_hpa: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
}

export interface ExternalWindProfilePoint {
  altitude_m: number;
  pressure_hpa: number;
  speed_kmh: number;
  direction_deg: number;
}

export interface ExternalWindForecastPoint {
  timestamp: string;
  speed_kmh: number;
  direction_deg: number;
}

function resolveWindMcpScriptPath(): string {
  const explicitPath = process.env["SKYNAV_WIND_MCP_PATH"];
  const candidates = [
    explicitPath,
    resolve(currentDir, "..", "..", "mcp-servers", "dist", "skynav-wind", "index.js"),
    resolve(currentDir, "..", "..", "..", "..", "mcp-servers", "dist", "skynav-wind", "index.js"),
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error("skynav-wind MCP server script not found");
}

function parseToolResult<T>(result: unknown): T {
  const toolResult = result as McpToolCallResult | undefined;
  const text = toolResult?.content?.find((item) => item.type === "text")?.text;
  if (!text) {
    throw new Error("MCP tool response did not contain text content");
  }
  return JSON.parse(text) as T;
}

async function callWindMcpTool<T>(
  toolName: WindMcpToolName,
  args: Record<string, unknown>,
): Promise<T> {
  const scriptPath = resolveWindMcpScriptPath();
  const child = spawn(process.execPath, [scriptPath], {
    cwd: dirname(scriptPath),
    env: process.env,
    stdio: ["pipe", "pipe", "pipe"],
  });

  const stdout = createInterface({ input: child.stdout });
  const stderr = createInterface({ input: child.stderr });
  let settled = false;
  let stderrBuffer = "";
  let timeout: NodeJS.Timeout | undefined;

  const cleanup = () => {
    if (timeout) clearTimeout(timeout);
    stdout.close();
    stderr.close();
    if (!child.killed) {
      child.kill();
    }
  };

  return new Promise<T>((resolvePromise, rejectPromise) => {
    const rejectOnce = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      rejectPromise(error);
    };

    const resolveOnce = (value: T) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolvePromise(value);
    };

    timeout = setTimeout(() => {
      rejectOnce(new Error(`Timed out calling MCP tool ${toolName}`));
    }, MCP_TIMEOUT_MS);

    stderr.on("line", (line) => {
      stderrBuffer = stderrBuffer ? `${stderrBuffer}\n${line}` : line;
    });

    child.on("error", (error) => {
      rejectOnce(error);
    });

    child.on("exit", (code) => {
      if (settled) return;
      const detail = stderrBuffer ? `: ${stderrBuffer}` : "";
      rejectOnce(new Error(`MCP process exited before completing (code ${code ?? "unknown"})${detail}`));
    });

    stdout.on("line", (line) => {
      let message: McpResponse;
      try {
        message = JSON.parse(line) as McpResponse;
      } catch {
        return;
      }

      if (message.error) {
        const detail = message.error.message ?? "Unknown MCP error";
        rejectOnce(new Error(detail));
        return;
      }

      if (message.id === 1 && message.result) {
        child.stdin.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            method: "notifications/initialized",
            params: {},
          })}\n`,
        );
        child.stdin.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: {
              name: toolName,
              arguments: args,
            },
          })}\n`,
        );
        return;
      }

      if (message.id === 2) {
        try {
          resolveOnce(parseToolResult<T>(message.result));
        } catch (error) {
          rejectOnce(error instanceof Error ? error : new Error(String(error)));
        }
      }
    });

    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: {
            name: "skynav-backend",
            version: "1.0.0",
          },
        },
      })}\n`,
    );
  });
}

export async function getCurrentWeatherFromMcp(input: {
  latitude: number;
  longitude: number;
}): Promise<{ observation: ExternalWeatherObservation }> {
  return callWindMcpTool("get_current_weather", input);
}

export async function getWindAtAltitudeFromMcp(input: {
  latitude: number;
  longitude: number;
}): Promise<{ profile: ExternalWindProfilePoint[] }> {
  return callWindMcpTool("get_wind_at_altitude", input);
}

export async function getWindForecastFromMcp(input: {
  latitude: number;
  longitude: number;
  altitude_m?: number;
}): Promise<{ forecast: ExternalWindForecastPoint[] }> {
  return callWindMcpTool("get_wind_forecast", input);
}
