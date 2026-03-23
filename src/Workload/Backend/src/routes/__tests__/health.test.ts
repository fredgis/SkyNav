import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import express from "express";

// ---------------------------------------------------------------------------
// Mock node:fs — prevent real filesystem access.
// The factory runs BEFORE the SUT is loaded, so module-level readFileSync
// (for package.json version) and later calls from checkMcpConfig() both
// route through our fakes.
// ---------------------------------------------------------------------------
const existsSyncMock = vi.fn((_p: string): boolean => true);
const readFileSyncMock = vi.fn((_p: string, _e?: string): string => {
  if (typeof _p === "string" && _p.includes("package.json")) {
    return JSON.stringify({ version: "1.2.3" });
  }
  return JSON.stringify({ mcpServers: {} });
});

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    existsSync: (...args: [string]) => existsSyncMock(...args),
    readFileSync: (...args: [string, string]) => readFileSyncMock(...args),
  };
});

// ---------------------------------------------------------------------------
// Mock global fetch — prevent real HTTP calls.
// ---------------------------------------------------------------------------
const fetchMock = vi.fn<
  [input: string | URL | Request, init?: RequestInit],
  Promise<Response>
>();

// ---------------------------------------------------------------------------
// Env snapshot — restored after each test
// ---------------------------------------------------------------------------
const ORIGINAL_ENV = { ...process.env };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Set all REQUIRED_ENV_KEYS to valid placeholder values. */
function setAllRequiredEnv(): void {
  process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
  process.env["SKYNAV_EVENTHOUSE_DATABASE"] = "skynav_db";
  process.env["SKYNAV_ONTOLOGY_API_URL"] = "https://ontology.test.local";
  process.env["SKYNAV_ONTOLOGY_NAME"] = "skynav";
  process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id-test";
  process.env["SKYNAV_AAD_TENANT_ID"] = "tenant-id-test";
}

/**
 * Configure the fs mocks for the mcp.json check.
 * Package.json always returns `{ version: "1.2.3" }`.
 */
function setupFsMocks(opts: {
  mcpExists?: boolean;
  mcpContent?: string;
}): void {
  const { mcpExists = true, mcpContent = JSON.stringify({ mcpServers: {} }) } =
    opts;

  existsSyncMock.mockImplementation((_path: string) => mcpExists);

  readFileSyncMock.mockImplementation((path: string) => {
    if (path.includes("package.json")) {
      return JSON.stringify({ version: "1.2.3" });
    }
    return mcpContent;
  });
}

/**
 * Import a fresh health router. Because `isProduction` and `appVersion` are
 * captured at module-load time we must `vi.resetModules()` first so the new
 * import re-evaluates with the current `process.env`.
 */
async function importFreshRouter(): Promise<express.Router> {
  vi.resetModules();
  const mod = await import("../health.js");
  return mod.healthRouter;
}

function buildApp(router: express.Router): express.Express {
  const app = express();
  app.use(express.json());
  app.use("/health", router);
  return app;
}

// =========================================================================
// Tests
// =========================================================================

describe("Health route", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    existsSyncMock.mockReset();
    readFileSyncMock.mockReset();
    // Default FS behaviour — healthy path
    setupFsMocks({});
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.restoreAllMocks();
  });

  // -----------------------------------------------------------------------
  // 1. aggregateStatus logic (tested via the full endpoint)
  // -----------------------------------------------------------------------
  describe("aggregateStatus", () => {
    it("returns healthy when ALL components are healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("healthy");
      expect(res.body.components.kql_eventhouse.status).toBe("healthy");
      expect(res.body.components.fabric_iq_api.status).toBe("healthy");
      expect(res.body.components.mcp_config.status).toBe("healthy");
      expect(res.body.components.environment.status).toBe("healthy");
    });

    it("returns unhealthy when KQL eventhouse is unhealthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      fetchMock.mockImplementation(async (url) => {
        const u = typeof url === "string" ? url : String(url);
        if (u.includes("kql")) throw new Error("ECONNREFUSED");
        return new Response(null, { status: 200 });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body.status).toBe("unhealthy");
      expect(res.body.components.kql_eventhouse.status).toBe("unhealthy");
    });

    it("returns unhealthy when environment check is unhealthy", async () => {
      process.env.NODE_ENV = "development";
      // No required env vars → all missing → unhealthy
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body.status).toBe("unhealthy");
      expect(res.body.components.environment.status).toBe("unhealthy");
    });

    it("returns degraded when fabric_iq returns non-200 but critical components healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      fetchMock.mockImplementation(async (url) => {
        const u = typeof url === "string" ? url : String(url);
        if (u.includes("ontology")) return new Response(null, { status: 503 });
        return new Response(null, { status: 200 });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.error).toBe("HTTP 503");
    });

    it("returns degraded for mixed non-critical degradation (fabric_iq + mcp_config)", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      fetchMock.mockImplementation(async (url) => {
        const u = typeof url === "string" ? url : String(url);
        if (u.includes("ontology")) return new Response(null, { status: 500 });
        return new Response(null, { status: 200 });
      });
      setupFsMocks({ mcpExists: false });

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.status).toBe("degraded");
      expect(res.body.components.mcp_config.status).toBe("degraded");
    });
  });

  // -----------------------------------------------------------------------
  // 2. checkEnvironment logic
  // -----------------------------------------------------------------------
  describe("checkEnvironment", () => {
    it("reports healthy when all required env vars are set", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.components.environment.status).toBe("healthy");
      expect(res.body.components.environment.error).toBeUndefined();
    });

    it("reports unhealthy and lists missing vars in development mode", async () => {
      process.env.NODE_ENV = "development";
      // Set only 2 of 6
      process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id-test";
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      expect(env.error).toContain("Missing:");
      expect(env.error).toContain("SKYNAV_EVENTHOUSE_DATABASE");
      expect(env.error).toContain("SKYNAV_ONTOLOGY_API_URL");
      expect(env.error).toContain("SKYNAV_ONTOLOGY_NAME");
      expect(env.error).toContain("SKYNAV_AAD_TENANT_ID");
    });

    it("reports unhealthy with sanitised count in production mode", async () => {
      process.env.NODE_ENV = "production";
      process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id-test";
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      expect(env.error).toMatch(/4 required env var\(s\) missing/);
      // Must NOT leak variable names in production
      expect(env.error).not.toContain("SKYNAV_EVENTHOUSE_DATABASE");
    });

    it("reports unhealthy when ALL env vars are missing (development)", async () => {
      process.env.NODE_ENV = "development";
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      expect(env.error).toContain("Missing:");
      expect(env.error).toContain("SKYNAV_EVENTHOUSE_CLUSTER_URL");
      expect(env.error).toContain("SKYNAV_AAD_TENANT_ID");
    });

    it("reports unhealthy with full count when ALL env vars are missing (production)", async () => {
      process.env.NODE_ENV = "production";
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      expect(env.error).toMatch(/6 required env var\(s\) missing/);
    });
  });

  // -----------------------------------------------------------------------
  // 3. checkMcpConfig logic
  // -----------------------------------------------------------------------
  describe("checkMcpConfig", () => {
    it("reports healthy when mcp.json exists and is valid JSON", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      setupFsMocks({
        mcpExists: true,
        mcpContent: JSON.stringify({ mcpServers: { geospatial: {} } }),
      });

      const res = await request(app).get("/health");

      expect(res.body.components.mcp_config.status).toBe("healthy");
      expect(res.body.components.mcp_config.error).toBeUndefined();
    });

    it("reports degraded when mcp.json is missing — development shows path", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      setupFsMocks({ mcpExists: false });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      expect(mcp.error).toContain("mcp.json not found at");
    });

    it("reports degraded when mcp.json is missing — production sanitises error", async () => {
      process.env.NODE_ENV = "production";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      setupFsMocks({ mcpExists: false });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      expect(mcp.error).toBe("mcp.json not found");
      // Must NOT expose filesystem paths in production
      expect(mcp.error).not.toContain("/src/");
      expect(mcp.error).not.toContain("\\src\\");
    });

    it("reports degraded when mcp.json contains invalid JSON — development shows parse error", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      setupFsMocks({ mcpExists: true, mcpContent: "{ invalid json !!!" });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      expect(mcp.error).toBeDefined();
      expect(typeof mcp.error).toBe("string");
      expect((mcp.error as string).length).toBeGreaterThan(0);
    });

    it("reports degraded when mcp.json contains invalid JSON — production shows generic message", async () => {
      process.env.NODE_ENV = "production";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      setupFsMocks({ mcpExists: true, mcpContent: "NOT VALID JSON {{{{" });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      expect(mcp.error).toBe("Failed to parse mcp.json");
    });

    it("uses SKYNAV_MCP_CONFIG_PATH when set", async () => {
      process.env.NODE_ENV = "development";
      process.env.SKYNAV_MCP_CONFIG_PATH = "/custom/path/mcp.json";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      existsSyncMock.mockImplementation((p: string) =>
        p === "/custom/path/mcp.json"
      );
      readFileSyncMock.mockImplementation((p: string) => {
        if (p.includes("package.json"))
          return JSON.stringify({ version: "1.2.3" });
        if (p === "/custom/path/mcp.json")
          return JSON.stringify({ mcpServers: {} });
        throw new Error(`Unexpected readFileSync: ${p}`);
      });

      const res = await request(app).get("/health");

      expect(res.body.components.mcp_config.status).toBe("healthy");
    });
  });

  // -----------------------------------------------------------------------
  // 4. KQL Eventhouse component checks
  // -----------------------------------------------------------------------
  describe("checkKqlEventhouse", () => {
    it("reports unhealthy when SKYNAV_EVENTHOUSE_CLUSTER_URL is not set", async () => {
      process.env.NODE_ENV = "development";
      // All except cluster URL
      process.env["SKYNAV_EVENTHOUSE_DATABASE"] = "skynav_db";
      process.env["SKYNAV_ONTOLOGY_API_URL"] = "https://ontology.test.local";
      process.env["SKYNAV_ONTOLOGY_NAME"] = "skynav";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "cid";
      process.env["SKYNAV_AAD_TENANT_ID"] = "tid";
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.components.kql_eventhouse.status).toBe("unhealthy");
      expect(res.body.components.kql_eventhouse.error).toContain(
        "SKYNAV_EVENTHOUSE_CLUSTER_URL not set"
      );
    });

    it("reports healthy when KQL endpoint returns 200", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.components.kql_eventhouse.status).toBe("healthy");
      expect(res.body.components.kql_eventhouse.latencyMs).toBeTypeOf("number");
    });

    it("reports degraded when KQL endpoint returns non-200", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      fetchMock.mockImplementation(async (url) => {
        const u = typeof url === "string" ? url : String(url);
        if (u.includes("kql")) return new Response(null, { status: 401 });
        return new Response(null, { status: 200 });
      });

      const res = await request(app).get("/health");

      expect(res.body.components.kql_eventhouse.status).toBe("degraded");
      expect(res.body.components.kql_eventhouse.error).toBe("HTTP 401");
    });
  });

  // -----------------------------------------------------------------------
  // 5. Fabric IQ API component checks
  // -----------------------------------------------------------------------
  describe("checkFabricIqApi", () => {
    it("reports degraded when SKYNAV_ONTOLOGY_API_URL is not set", async () => {
      process.env.NODE_ENV = "development";
      process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
      process.env["SKYNAV_EVENTHOUSE_DATABASE"] = "skynav_db";
      process.env["SKYNAV_ONTOLOGY_NAME"] = "skynav";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "cid";
      process.env["SKYNAV_AAD_TENANT_ID"] = "tid";
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.components.fabric_iq_api.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.error).toContain(
        "SKYNAV_ONTOLOGY_API_URL not set"
      );
    });

    it("reports unhealthy when Fabric IQ fetch throws", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      fetchMock.mockImplementation(async (url) => {
        const u = typeof url === "string" ? url : String(url);
        if (u.includes("ontology")) throw new Error("DNS resolution failed");
        return new Response(null, { status: 200 });
      });

      const res = await request(app).get("/health");

      expect(res.body.components.fabric_iq_api.status).toBe("unhealthy");
      expect(res.body.components.fabric_iq_api.error).toBe(
        "DNS resolution failed"
      );
    });
  });

  // -----------------------------------------------------------------------
  // 6. Full GET /health — response shape & HTTP status codes
  // -----------------------------------------------------------------------
  describe("GET /health — integration", () => {
    it("returns 200 with the correct shape when all components healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/json/);
      expect(res.body).toEqual(
        expect.objectContaining({
          status: "healthy",
          timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
          uptime: expect.any(Number),
          version: "1.2.3",
          components: expect.objectContaining({
            kql_eventhouse: expect.objectContaining({ status: "healthy" }),
            fabric_iq_api: expect.objectContaining({ status: "healthy" }),
            mcp_config: expect.objectContaining({ status: "healthy" }),
            environment: expect.objectContaining({ status: "healthy" }),
          }),
        })
      );
    });

    it("returns 503 when the overall status is unhealthy", async () => {
      process.env.NODE_ENV = "development";
      // No required env vars → unhealthy
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body.status).toBe("unhealthy");
    });

    it("returns 200 when the overall status is degraded", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      fetchMock.mockImplementation(async (url) => {
        const u = typeof url === "string" ? url : String(url);
        if (u.includes("ontology")) return new Response(null, { status: 500 });
        return new Response(null, { status: 200 });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("degraded");
    });

    it("includes uptime as a non-negative integer", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.uptime).toBeTypeOf("number");
      expect(res.body.uptime).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(res.body.uptime)).toBe(true);
    });

    it("includes a valid ISO 8601 timestamp", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      const parsed = new Date(res.body.timestamp as string);
      expect(parsed.toISOString()).toBe(res.body.timestamp);
    });

    it("reports version from package.json", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.version).toBe("1.2.3");
    });

    it("always includes exactly four component keys", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      const keys = Object.keys(res.body.components as Record<string, unknown>);
      expect(keys).toContain("kql_eventhouse");
      expect(keys).toContain("fabric_iq_api");
      expect(keys).toContain("mcp_config");
      expect(keys).toContain("environment");
      expect(keys).toHaveLength(4);
    });

    it("includes latencyMs only for endpoint-based checks", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const app = buildApp(await importFreshRouter());

      const res = await request(app).get("/health");

      expect(res.body.components.kql_eventhouse.latencyMs).toBeTypeOf("number");
      expect(res.body.components.fabric_iq_api.latencyMs).toBeTypeOf("number");
      expect(res.body.components.mcp_config.latencyMs).toBeUndefined();
      expect(res.body.components.environment.latencyMs).toBeUndefined();
    });
  });
});
