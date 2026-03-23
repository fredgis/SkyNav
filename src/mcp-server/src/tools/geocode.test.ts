import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { GeocodeResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callGeocodeTool(args: Record<string, unknown>) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "geocode",
    arguments: args,
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callGeocodeTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("geocode", () => {
  it("forward mode resolves place name to coordinates", async () => {
    const result = await callGeocodeTool({
      mode: "forward",
      query: "Amboise, France",
    });
    const data = parseResponse<GeocodeResponse>(result);

    expect(data.latitude).toBeCloseTo(47.413, 1);
    expect(data.longitude).toBeCloseTo(0.985, 1);
    expect(data.displayName).toContain("Amboise");
  });

  it("reverse mode returns display name for coordinates", async () => {
    const result = await callGeocodeTool({
      mode: "reverse",
      latitude: 47.4133,
      longitude: 0.9847,
    });
    const data = parseResponse<GeocodeResponse>(result);

    expect(data.displayName).toContain("Amboise");
    expect(data.latitude).toBeCloseTo(47.413, 1);
  });

  it("rejects forward mode without query", async () => {
    const result = await callGeocodeTool({
      mode: "forward",
    });
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects reverse mode without lat/lon", async () => {
    const result = await callGeocodeTool({
      mode: "reverse",
    });
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("VALIDATION_ERROR");
  });

  it("verifies User-Agent header on Nominatim request", async () => {
    let capturedUserAgent = "";
    mockServer.use(
      http.get("https://nominatim.openstreetmap.org/search", ({ request }) => {
        capturedUserAgent = request.headers.get("user-agent") ?? "";
        return HttpResponse.json([
          { lat: "47.4133", lon: "0.9847", display_name: "Amboise" },
        ]);
      }),
    );
    await callGeocodeTool({ mode: "forward", query: "Amboise" });
    expect(capturedUserAgent).toBe("SkyNav/1.0 (skynav-mcp)");
  });

  it("returns UPSTREAM_ERROR on HTTP 429 rate limit", async () => {
    mockServer.use(
      http.get("https://nominatim.openstreetmap.org/search", () =>
        new HttpResponse(null, { status: 429, statusText: "Too Many Requests" }),
      ),
    );
    const result = await callGeocodeTool({
      mode: "forward",
      query: "Amboise",
    });
    const data = parseResponse<{ error: { code: string; status: number } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
    expect(data.error.status).toBe(429);
  });

  it("verifies User-Agent header on reverse Nominatim request", async () => {
    let capturedUserAgent = "";
    mockServer.use(
      http.get("https://nominatim.openstreetmap.org/reverse", ({ request }) => {
        capturedUserAgent = request.headers.get("user-agent") ?? "";
        return HttpResponse.json({
          lat: "47.4133",
          lon: "0.9847",
          display_name: "Amboise, France",
        });
      }),
    );
    await callGeocodeTool({ mode: "reverse", latitude: 47.4133, longitude: 0.9847 });
    expect(capturedUserAgent).toBe("SkyNav/1.0 (skynav-mcp)");
  });

  it("returns MCP response format", async () => {
    const result = await callGeocodeTool({
      mode: "forward",
      query: "Amboise, France",
    });
    const content = result.content as Array<{ type: string; text: string }>;
    expect(content).toHaveLength(1);
    expect(content[0]!.type).toBe("text");
    expect(() => JSON.parse(content[0]!.text)).not.toThrow();
  });
});
