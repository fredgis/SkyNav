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
    tc = await createTestClient();
    const result = await tc.client.callTool({
      name: "get-weather",
      arguments: { latitude: 47.4, longitude: 0.9 },
    });
    const content = result.content as Array<{ type: string; text: string }>;
    expect(content).toHaveLength(1);
    expect(content[0]!.type).toBe("text");
    const parsed = JSON.parse(content[0]!.text);
    expect(parsed).toBeDefined();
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
});
