import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../test/helpers.js";

const TOOL_NAMES = [
  "get-weather",
  "get-wind-profile",
  "get-notams",
  "geocode",
  "get-elevation",
  "get-sun-times",
  "get-air-quality",
  "search-pois",
] as const;

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

describe("MCP Server Lifecycle", () => {
  it("registers exactly 8 tools", async () => {
    tc = await createTestClient();
    const { tools } = await tc.client.listTools();
    expect(tools).toHaveLength(8);
    
    // T044: Verify all 8 tool names explicitly match the expected list per FR-001
    const actualNames = tools.map((t) => t.name).sort();
    const expectedNames = [...TOOL_NAMES].sort();
    expect(actualNames).toEqual(expectedNames);
  });

  it("all 8 tool names are discoverable", async () => {
    tc = await createTestClient();
    for (const name of TOOL_NAMES) {
      const result = await tc.client.callTool({
        name,
        arguments: name === "geocode"
          ? { mode: "forward", query: "test" }
          : name === "get-notams"
            ? {
                minLatitude: 47.0, maxLatitude: 47.5,
                minLongitude: 0.5, maxLongitude: 1.5,
                startDate: "2026-03-05", endDate: "2026-03-06",
              }
            : name === "search-pois"
              ? { latitude: 47.4, longitude: 0.9, tag: "park" }
              : { latitude: 47.4, longitude: 0.9 },
      });
      const content = result.content as Array<{ type: string; text: string }>;
      expect(content).toHaveLength(1);
      expect(content[0]!.type).toBe("text");
      expect(() => JSON.parse(content[0]!.text)).not.toThrow();
    }
  });

  it("all tool responses have consistent MCP format", async () => {
    // T046: Test ALL 8 tools, not just get-weather. Each must return { content: [{ type: "text", text: validJSON }] } per FR-012/SC-003
    tc = await createTestClient();
    
    const testCases = [
      { name: "get-weather", args: { latitude: 47.4, longitude: 0.9 } },
      { name: "get-wind-profile", args: { latitude: 47.4, longitude: 0.9 } },
      { name: "get-notams", args: { minLatitude: 47.0, maxLatitude: 47.5, minLongitude: 0.5, maxLongitude: 1.5, startDate: "2026-03-05", endDate: "2026-03-06" } },
      { name: "geocode", args: { mode: "forward", query: "test" } },
      { name: "get-elevation", args: { latitude: 47.4, longitude: 0.9 } },
      { name: "get-sun-times", args: { latitude: 47.4, longitude: 0.9 } },
      { name: "get-air-quality", args: { latitude: 47.4, longitude: 0.9 } },
      { name: "search-pois", args: { latitude: 47.4, longitude: 0.9, tag: "park" } },
    ];

    for (const { name, args } of testCases) {
      const result = await tc.client.callTool({ name, arguments: args });
      const content = result.content as Array<{ type: string; text: string }>;
      
      expect(content, `${name}: content array missing`).toHaveLength(1);
      expect(content[0]!.type, `${name}: type must be "text"`).toBe("text");
      
      // Verify the text is valid JSON
      const parsed = JSON.parse(content[0]!.text);
      expect(parsed, `${name}: JSON parse failed`).toBeDefined();
    }
  });
});

describe("Tool Discovery", () => {
  it("each tool schema includes param names and descriptions", async () => {
    // T045: Verify descriptions AND constraints (min/max for lat/lon) per FR-011
    tc = await createTestClient();
    const { tools } = await tc.client.listTools();

    for (const tool of tools) {
      expect(tool.name).toBeTruthy();
      expect(tool.inputSchema).toBeDefined();
      expect(tool.inputSchema.type).toBe("object");

      const props = tool.inputSchema.properties as Record<string, { description?: string; minimum?: number; maximum?: number }> | undefined;
      expect(props).toBeDefined();

      // Every param must have a description (.describe() annotation)
      for (const [paramName, paramSchema] of Object.entries(props!)) {
        expect(paramSchema.description, `${tool.name}.${paramName} missing .describe()`).toBeTruthy();
        
        // If it's a latitude/longitude field, verify constraints
        if (paramName.toLowerCase().includes("latitude")) {
          expect(paramSchema.minimum, `${tool.name}.${paramName} missing min constraint`).toBe(-90);
          expect(paramSchema.maximum, `${tool.name}.${paramName} missing max constraint`).toBe(90);
        }
        if (paramName.toLowerCase().includes("longitude")) {
          expect(paramSchema.minimum, `${tool.name}.${paramName} missing min constraint`).toBe(-180);
          expect(paramSchema.maximum, `${tool.name}.${paramName} missing max constraint`).toBe(180);
        }
      }
    }
  });

  it("tools have expected parameter names", async () => {
    tc = await createTestClient();
    const { tools } = await tc.client.listTools();
    const toolMap = new Map(tools.map((t) => [t.name, t]));

    const weatherParams = Object.keys(
      (toolMap.get("get-weather")!.inputSchema.properties ?? {}) as Record<string, unknown>,
    );
    expect(weatherParams).toContain("latitude");
    expect(weatherParams).toContain("longitude");

    const geocodeParams = Object.keys(
      (toolMap.get("geocode")!.inputSchema.properties ?? {}) as Record<string, unknown>,
    );
    expect(geocodeParams).toContain("mode");
    expect(geocodeParams).toContain("query");

    const notamParams = Object.keys(
      (toolMap.get("get-notams")!.inputSchema.properties ?? {}) as Record<string, unknown>,
    );
    expect(notamParams).toContain("minLatitude");
    expect(notamParams).toContain("maxLatitude");
    expect(notamParams).toContain("startDate");
  });
});

describe("Environment Variable Compliance", () => {
  it("uses SKYNAV_ prefix for credential references", async () => {
    tc = await createTestClient();
    const result = await tc.client.callTool({
      name: "get-notams",
      arguments: {
        minLatitude: 47.0, maxLatitude: 47.5,
        minLongitude: 0.5, maxLongitude: 1.5,
        startDate: "2026-03-05", endDate: "2026-03-06",
      },
    });
    const content = result.content as Array<{ type: string; text: string }>;
    const parsed = JSON.parse(content[0]!.text) as { error?: { code: string; message: string } };
    if (parsed.error) {
      expect(parsed.error.message).toContain("SKYNAV_");
    }
  });

  it("no hardcoded secrets in source files", async () => {
    // T047: Scan all .ts source files (not .test.ts) for hardcoded API keys/secrets per FR-014/SC-005/Constitution Principle II
    const fs = await import("fs/promises");
    const path = await import("path");
    
    const srcDir = path.resolve(import.meta.dirname);
    const toolsDir = path.join(srcDir, "tools");
    
    // Get all .ts files (exclude .test.ts)
    const allFiles = await fs.readdir(toolsDir);
    const sourceFiles = allFiles
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
      .map((f) => path.join(toolsDir, f));
    
    // Add root source files
    const rootFiles = ["index.ts", "http-client.ts", "errors.ts", "types.ts"];
    sourceFiles.push(...rootFiles.map((f) => path.join(srcDir, f)));
    
    // Patterns that indicate hardcoded secrets (case-insensitive)
    const forbiddenPatterns = [
      /api[_-]?key\s*[=:]\s*["'][a-zA-Z0-9]{20,}["']/i,  // api_key = "abc123..."
      /apikey\s*[=:]\s*["'][a-zA-Z0-9]{20,}["']/i,       // apiKey = "abc123..."
      /secret\s*[=:]\s*["'][a-zA-Z0-9]{20,}["']/i,       // secret = "abc123..."
      /password\s*[=:]\s*["'][^"']{8,}["']/i,            // password = "..."
      /bearer\s+[a-zA-Z0-9_-]{20,}/i,                    // Bearer token...
    ];
    
    for (const filePath of sourceFiles) {
      const content = await fs.readFile(filePath, "utf-8");
      
      for (const pattern of forbiddenPatterns) {
        const match = content.match(pattern);
        expect(match, `${path.basename(filePath)}: Found potential hardcoded secret: ${match?.[0].slice(0, 50)}`).toBeNull();
      }
      
      // Verify SKYNAV_ prefix convention for env var access
      const envAccessPattern = /process\.env\.([A-Z_]+)/g;
      let envMatch;
      while ((envMatch = envAccessPattern.exec(content)) !== null) {
        const varName = envMatch[1];
        // Allow common Node.js env vars (NODE_ENV) and require SKYNAV_ for all others
        if (varName && !varName.startsWith("NODE_") && !varName.startsWith("SKYNAV_")) {
          expect(varName, `${path.basename(filePath)}: Environment variable ${varName} must use SKYNAV_ prefix`).toMatch(/^SKYNAV_/);
        }
      }
    }
  });
});
