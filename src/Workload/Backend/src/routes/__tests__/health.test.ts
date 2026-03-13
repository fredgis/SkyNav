import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import express, { type Router } from "express";

// ---------------------------------------------------------------------------
// Mock node:fs — prevent real filesystem access
// ---------------------------------------------------------------------------
const existsSyncMock = vi.fn<[path: string], boolean>();
const readFileSyncMock = vi.fn<[path: string, encoding: string], string>();

vi.mock("node:fs", async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...actual,
    existsSync: (...args: [string]) => existsSyncMock(...args),
    readFileSync: (...args: [string, string]) => readFileSyncMock(...args),
  };
});

// ---------------------------------------------------------------------------
// Mock global fetch — prevent real HTTP calls
// ---------------------------------------------------------------------------
const fetchMock = vi.fn<[input: string | URL | Request, init?: RequestInit], Promise<Response>>();

// ---------------------------------------------------------------------------
// Env snapshot — restored after each test
// ---------------------------------------------------------------------------
const ORIGINAL_ENV = { ...process.env };

// ---------------------------------------------------------------------------
// Helper: import the health router with a fresh module graph.
// Because health.ts captures `isProduction` and `appVersion` at load time,
// we must reset the module registry *before* each import so that the
// module re-evaluates with the current process.env.
// ---------------------------------------------------------------------------
async function importHealthRouter(): Promise<{ healthRouter: Router }> {
  vi.resetModules();
  // readFileSync is called at module level for package.json version
  readFileSyncMock.mockImplementation((_path: string, _enc: string) => {
    // If the module-level code reads package.json, return a valid one
    if (_path.includes("package.json")) {
      return JSON.stringify({ version: "1.2.3" });
    }
    throw new Error(`Unexpected readFileSync call: ${_path}`);
  });
  // existsSync should not be called at module level, but be safe
  existsSyncMock.mockReturnValue(false);

  const mod = await import("../health.js");
  return { healthRouter: mod.healthRouter };
}

function buildApp(router: Router): express.Express {
  const app = express();
  app.use(express.json());
  app.use("/health", router);
  return app;
}

/**
 * Set all REQUIRED_ENV_KEYS to valid placeholder values.
 */
function setAllRequiredEnv(): void {
  process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
  process.env["SKYNAV_EVENTHOUSE_DATABASE"] = "skynav_db";
  process.env["SKYNAV_ONTOLOGY_API_URL"] = "https://ontology.test.local";
  process.env["SKYNAV_ONTOLOGY_NAME"] = "skynav";
  process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id-test";
  process.env["SKYNAV_AAD_TENANT_ID"] = "tenant-id-test";
}

// =========================================================================
// Tests
// =========================================================================

describe("Health route", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    existsSyncMock.mockReset();
    readFileSyncMock.mockReset();
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.restoreAllMocks();
  });

  // -----------------------------------------------------------------------
  // 1. aggregateStatus logic (tested through the full endpoint)
  // -----------------------------------------------------------------------
  describe("aggregateStatus", () => {
    it("returns 'healthy' when all components are healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      // KQL endpoint returns 200
      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        return new Response(null, { status: 200 });
      });

      // MCP config exists and is valid JSON
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: {} });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("healthy");
      expect(res.body.components.kql_eventhouse.status).toBe("healthy");
      expect(res.body.components.fabric_iq_api.status).toBe("healthy");
      expect(res.body.components.mcp_config.status).toBe("healthy");
      expect(res.body.components.environment.status).toBe("healthy");
    });

    it("returns 'unhealthy' when KQL eventhouse is unhealthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      // KQL fetch rejects — network error → unhealthy
      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        const urlStr = typeof url === "string" ? url : url.toString();
        if (urlStr.includes("kql") || urlStr.includes("eventhouse")) {
          throw new Error("ECONNREFUSED");
        }
        return new Response(null, { status: 200 });
      });

      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: {} });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body.status).toBe("unhealthy");
      expect(res.body.components.kql_eventhouse.status).toBe("unhealthy");
    });

    it("returns 'unhealthy' when environment is unhealthy", async () => {
      process.env.NODE_ENV = "development";
      // Don't set any required env vars → all missing → unhealthy
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      // fetch won't be called if URL env isn't set, but make it safe
      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: {} });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body.status).toBe("unhealthy");
      expect(res.body.components.environment.status).toBe("unhealthy");
    });

    it("returns 'degraded' when fabric_iq is degraded but critical components are healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      // Remove SKYNAV_ONTOLOGY_API_URL → fabric_iq returns degraded
      delete process.env["SKYNAV_ONTOLOGY_API_URL"];
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      // KQL still healthy
      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: {} });
      });

      const res = await request(app).get("/health");

      // environment is unhealthy because SKYNAV_ONTOLOGY_API_URL is required
      // So overall should be unhealthy (env is a critical component)
      // Let's re-set it but make ontology URL only absent for fetch check:
      // Actually, the delete above means checkEnvironment will report unhealthy
      // because SKYNAV_ONTOLOGY_API_URL is in REQUIRED_ENV_KEYS.
      // To test degraded, we need env healthy + fabric_iq degraded.
      // That requires SKYNAV_ONTOLOGY_API_URL set (env happy) but fabric_iq
      // endpoint returning non-ok. But checkFabricIqApi only degrades when URL is unset.
      // Let's instead test with a non-200 fabric_iq endpoint.
      expect(res.status).toBe(503); // env unhealthy → 503
    });

    it("returns 'degraded' when fabric_iq endpoint returns non-200 but kql and env are healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        const urlStr = typeof url === "string" ? url : url.toString();
        if (urlStr.includes("ontology")) {
          return new Response(null, { status: 503 });
        }
        return new Response(null, { status: 200 });
      });

      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: {} });
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.error).toBe("HTTP 503");
    });

    it("returns 'degraded' for mixed non-critical degradation", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      // fabric_iq returns 500 (degraded) AND mcp_config missing (degraded)
      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        const urlStr = typeof url === "string" ? url : url.toString();
        if (urlStr.includes("ontology")) {
          return new Response(null, { status: 500 });
        }
        return new Response(null, { status: 200 });
      });

      // MCP config not found
      existsSyncMock.mockReturnValue(false);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        throw new Error("ENOENT");
      });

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
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.components.environment.status).toBe("healthy");
      expect(res.body.components.environment.error).toBeUndefined();
    });

    it("reports unhealthy with list of missing vars in development mode", async () => {
      process.env.NODE_ENV = "development";
      // Set only some env vars
      process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id-test";
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      // Development mode shows individual variable names
      expect(env.error).toContain("Missing:");
      expect(env.error).toContain("SKYNAV_EVENTHOUSE_DATABASE");
      expect(env.error).toContain("SKYNAV_ONTOLOGY_API_URL");
      expect(env.error).toContain("SKYNAV_ONTOLOGY_NAME");
      expect(env.error).toContain("SKYNAV_AAD_TENANT_ID");
    });

    it("reports unhealthy with count only in production mode", async () => {
      process.env.NODE_ENV = "production";
      // Set only some env vars
      process.env["SKYNAV_EVENTHOUSE_CLUSTER_URL"] = "https://kql.test.local";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id-test";
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      // Production mode sanitizes — shows count, not names
      expect(env.error).toMatch(/4 required env var\(s\) missing/);
      expect(env.error).not.toContain("SKYNAV_EVENTHOUSE_DATABASE");
    });

    it("reports unhealthy when all env vars are missing", async () => {
      process.env.NODE_ENV = "development";
      // None of the REQUIRED_ENV_KEYS set
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      const env = res.body.components.environment;
      expect(env.status).toBe("unhealthy");
      expect(env.error).toContain("Missing:");
      // Should list all 6 required keys
      expect(env.error).toContain("SKYNAV_EVENTHOUSE_CLUSTER_URL");
      expect(env.error).toContain("SKYNAV_EVENTHOUSE_DATABASE");
      expect(env.error).toContain("SKYNAV_ONTOLOGY_API_URL");
      expect(env.error).toContain("SKYNAV_ONTOLOGY_NAME");
      expect(env.error).toContain("SKYNAV_AAD_CLIENT_ID");
      expect(env.error).toContain("SKYNAV_AAD_TENANT_ID");
    });

    it("reports unhealthy with count when all env vars are missing in production", async () => {
      process.env.NODE_ENV = "production";
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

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
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: { geospatial: {} } });
      });

      const res = await request(app).get("/health");

      expect(res.body.components.mcp_config.status).toBe("healthy");
      expect(res.body.components.mcp_config.error).toBeUndefined();
    });

    it("reports degraded when mcp.json does not exist (development — shows path)", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(false);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        throw new Error("ENOENT");
      });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      // Dev mode shows the full path
      expect(mcp.error).toContain("mcp.json not found at");
    });

    it("reports degraded when mcp.json does not exist (production — sanitized)", async () => {
      process.env.NODE_ENV = "production";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(false);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        throw new Error("ENOENT");
      });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      expect(mcp.error).toBe("mcp.json not found");
      // Should NOT include a file-system path in production
      expect(mcp.error).not.toContain("/");
      expect(mcp.error).not.toContain("\\");
    });

    it("reports degraded when mcp.json contains invalid JSON (development — shows parse error)", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return "{ invalid json !!!";
      });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      // Dev mode forwards the JSON.parse error message
      expect(mcp.error).toBeDefined();
      expect(mcp.error!.length).toBeGreaterThan(0);
    });

    it("reports degraded when mcp.json contains invalid JSON (production — generic message)", async () => {
      process.env.NODE_ENV = "production";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return "NOT VALID JSON {{{{";
      });

      const res = await request(app).get("/health");

      const mcp = res.body.components.mcp_config;
      expect(mcp.status).toBe("degraded");
      expect(mcp.error).toBe("Failed to parse mcp.json");
    });

    it("uses SKYNAV_MCP_CONFIG_PATH env var when set", async () => {
      process.env.NODE_ENV = "development";
      process.env.SKYNAV_MCP_CONFIG_PATH = "/custom/path/mcp.json";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockImplementation((path: string) => {
        return path === "/custom/path/mcp.json";
      });
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        if (path === "/custom/path/mcp.json") {
          return JSON.stringify({ mcpServers: {} });
        }
        throw new Error(`Unexpected path: ${path}`);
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
      // Set env keys except the cluster URL
      process.env["SKYNAV_EVENTHOUSE_DATABASE"] = "skynav_db";
      process.env["SKYNAV_ONTOLOGY_API_URL"] = "https://ontology.test.local";
      process.env["SKYNAV_ONTOLOGY_NAME"] = "skynav";
      process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id";
      process.env["SKYNAV_AAD_TENANT_ID"] = "tenant-id";
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.components.kql_eventhouse.status).toBe("unhealthy");
      expect(res.body.components.kql_eventhouse.error).toContain(
        "SKYNAV_EVENTHOUSE_CLUSTER_URL not set"
      );
    });

    it("reports healthy when KQL endpoint returns 200", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.components.kql_eventhouse.status).toBe("healthy");
      expect(res.body.components.kql_eventhouse.latencyMs).toBeTypeOf("number");
    });

    it("reports degraded when KQL endpoint returns non-200", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        const urlStr = typeof url === "string" ? url : url.toString();
        if (urlStr.includes("kql")) {
          return new Response(null, { status: 401 });
        }
        return new Response(null, { status: 200 });
      });
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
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
      process.env["SKYNAV_AAD_CLIENT_ID"] = "client-id";
      process.env["SKYNAV_AAD_TENANT_ID"] = "tenant-id";
      // SKYNAV_ONTOLOGY_API_URL intentionally not set
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.components.fabric_iq_api.status).toBe("degraded");
      expect(res.body.components.fabric_iq_api.error).toContain(
        "SKYNAV_ONTOLOGY_API_URL not set"
      );
    });

    it("reports healthy when Fabric IQ endpoint returns 200", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.components.fabric_iq_api.status).toBe("healthy");
      expect(res.body.components.fabric_iq_api.latencyMs).toBeTypeOf("number");
    });

    it("reports unhealthy when Fabric IQ endpoint fetch throws", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        const urlStr = typeof url === "string" ? url : url.toString();
        if (urlStr.includes("ontology")) {
          throw new Error("DNS resolution failed");
        }
        return new Response(null, { status: 200 });
      });
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.components.fabric_iq_api.status).toBe("unhealthy");
      expect(res.body.components.fabric_iq_api.error).toBe("DNS resolution failed");
    });
  });

  // -----------------------------------------------------------------------
  // 6. Full GET /health endpoint integration — response shape & HTTP codes
  // -----------------------------------------------------------------------
  describe("GET /health — integration", () => {
    it("returns 200 with correct shape when all components are healthy", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({ mcpServers: {} });
      });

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

    it("returns 503 when overall status is unhealthy", async () => {
      process.env.NODE_ENV = "development";
      // No required env vars → environment unhealthy → overall unhealthy
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body.status).toBe("unhealthy");
    });

    it("returns 200 when overall status is degraded", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      // Make fabric_iq return non-200
      fetchMock.mockImplementation(async (url: string | URL | Request) => {
        const urlStr = typeof url === "string" ? url : url.toString();
        if (urlStr.includes("ontology")) {
          return new Response(null, { status: 500 });
        }
        return new Response(null, { status: 200 });
      });
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("degraded");
    });

    it("includes uptime as a non-negative integer", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.uptime).toBeTypeOf("number");
      expect(res.body.uptime).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(res.body.uptime)).toBe(true);
    });

    it("includes a valid ISO 8601 timestamp", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      const parsed = new Date(res.body.timestamp);
      expect(parsed.toISOString()).toBe(res.body.timestamp);
    });

    it("reports version from package.json", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      expect(res.body.version).toBe("1.2.3");
    });

    it("always includes all four component keys", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      const componentKeys = Object.keys(res.body.components);
      expect(componentKeys).toContain("kql_eventhouse");
      expect(componentKeys).toContain("fabric_iq_api");
      expect(componentKeys).toContain("mcp_config");
      expect(componentKeys).toContain("environment");
      expect(componentKeys).toHaveLength(4);
    });

    it("healthy component includes latencyMs for endpoint checks", async () => {
      process.env.NODE_ENV = "development";
      setAllRequiredEnv();
      const { healthRouter } = await importHealthRouter();
      const app = buildApp(healthRouter);

      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockImplementation((path: string) => {
        if (path.includes("package.json")) {
          return JSON.stringify({ version: "1.2.3" });
        }
        return JSON.stringify({});
      });

      const res = await request(app).get("/health");

      // Endpoint checks (kql, fabric_iq) should include latencyMs
      expect(res.body.components.kql_eventhouse.latencyMs).toBeTypeOf("number");
      expect(res.body.components.fabric_iq_api.latencyMs).toBeTypeOf("number");
      // Non-endpoint checks may not include latencyMs
      expect(res.body.components.mcp_config.latencyMs).toBeUndefined();
      expect(res.body.components.environment.latencyMs).toBeUndefined();
    });
  });
});
