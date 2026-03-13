import { Router } from "express";
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const healthRouter = Router();

const startTime = Date.now();

interface ComponentHealth {
  status: "healthy" | "degraded" | "unhealthy";
  latencyMs?: number;
  error?: string;
}

interface HealthResponse {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  uptime: number;
  version: string;
  components: Record<string, ComponentHealth>;
}

const REQUIRED_ENV_VARS = [
  "SKYNAV_EVENTHOUSE_CLUSTER_URL",
  "SKYNAV_EVENTHOUSE_DATABASE",
  "SKYNAV_AAD_CLIENT_ID",
  "SKYNAV_AAD_TENANT_ID",
] as const;

const HEALTH_TIMEOUT_MS = 5_000;

async function checkEndpoint(url: string): Promise<ComponentHealth> {
  const start = Date.now();
  try {
    const response = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - start;
    return response.ok
      ? { status: "healthy", latencyMs }
      : { status: "degraded", latencyMs, error: `HTTP ${response.status}` };
  } catch (err) {
    return {
      status: "unhealthy",
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

function checkKqlEventhouse(): Promise<ComponentHealth> {
  const url = process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"];
  if (!url) {
    return Promise.resolve({
      status: "unhealthy",
      error: "SKYNAV_EVENTHOUSE_CLUSTER_URL not set",
    });
  }
  return checkEndpoint(url);
}

function checkFabricIqApi(): Promise<ComponentHealth> {
  const url = process.env["SKYNAV_ONTOLOGY_API_URL"];
  if (!url) {
    return Promise.resolve({
      status: "degraded",
      error: "SKYNAV_ONTOLOGY_API_URL not set",
    });
  }
  return checkEndpoint(url);
}

function checkMcpConfig(): ComponentHealth {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  // Resolve from Backend project root → ../../mcp.json lands in src/
  const mcpPath = resolve(currentDir, "..", "..", "..", "mcp.json");
  try {
    if (!existsSync(mcpPath)) {
      return { status: "degraded", error: `mcp.json not found at ${mcpPath}` };
    }
    JSON.parse(readFileSync(mcpPath, "utf-8"));
    return { status: "healthy" };
  } catch (err) {
    return {
      status: "degraded",
      error: err instanceof Error ? err.message : "Failed to parse mcp.json",
    };
  }
}

function checkEnvironment(): ComponentHealth {
  const missing = REQUIRED_ENV_VARS.filter((v) => !process.env[v]);
  if (missing.length === 0) {
    return { status: "healthy" };
  }
  if (missing.length === REQUIRED_ENV_VARS.length) {
    return { status: "unhealthy", error: `Missing all: ${missing.join(", ")}` };
  }
  return { status: "unhealthy", error: `Missing: ${missing.join(", ")}` };
}

function aggregateStatus(
  components: Record<string, ComponentHealth>
): HealthResponse["status"] {
  const statuses = Object.values(components).map((c) => c.status);
  if (statuses.every((s) => s === "healthy")) return "healthy";

  // Critical components — if either is unhealthy the whole system is unhealthy
  const kql = components["kql_eventhouse"];
  const env = components["environment"];
  if (kql?.status === "unhealthy" || env?.status === "unhealthy") {
    return "unhealthy";
  }
  return "degraded";
}

healthRouter.get("/", async (_req, res) => {
  const [kql, fabricIq] = await Promise.all([
    checkKqlEventhouse(),
    checkFabricIqApi(),
  ]);

  const components: Record<string, ComponentHealth> = {
    kql_eventhouse: kql,
    fabric_iq_api: fabricIq,
    mcp_config: checkMcpConfig(),
    environment: checkEnvironment(),
  };

  const status = aggregateStatus(components);

  const response: HealthResponse = {
    status,
    timestamp: new Date().toISOString(),
    uptime: Math.floor((Date.now() - startTime) / 1000),
    version: "0.1.0",
    components,
  };

  res.status(status === "unhealthy" ? 503 : 200).json(response);
});
