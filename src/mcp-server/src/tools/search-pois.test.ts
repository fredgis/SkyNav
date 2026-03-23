import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { SearchPoisResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callSearchPoisTool(args: Record<string, unknown>) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "search-pois",
    arguments: args,
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callSearchPoisTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("search-pois", () => {
  it("returns POIs with name, type, coordinates, and distance", async () => {
    const result = await callSearchPoisTool({
      latitude: 47.4133,
      longitude: 0.9847,
      tag: "park",
    });
    const data = parseResponse<SearchPoisResponse>(result);

    expect(data.pois.length).toBeGreaterThan(0);
    expect(data.pois[0]).toMatchObject({
      name: expect.any(String),
      type: expect.any(String),
      latitude: expect.any(Number),
      longitude: expect.any(Number),
      distance_m: expect.any(Number),
    });
  });

  it("returns results sorted by distance", async () => {
    const result = await callSearchPoisTool({
      latitude: 47.4133,
      longitude: 0.9847,
      tag: "park",
    });
    const data = parseResponse<SearchPoisResponse>(result);

    for (let i = 1; i < data.pois.length; i++) {
      expect(data.pois[i]!.distance_m).toBeGreaterThanOrEqual(data.pois[i - 1]!.distance_m);
    }
  });

  it("returns empty pois array when no matches (not error)", async () => {
    mockServer.use(
      http.post("https://overpass-api.de/api/interpreter", () =>
        HttpResponse.json({ elements: [] }),
      ),
    );
    const result = await callSearchPoisTool({
      latitude: 47.4133,
      longitude: 0.9847,
      tag: "nonexistent",
    });
    const data = parseResponse<SearchPoisResponse>(result);
    expect(data.pois).toEqual([]);
  });

  it("computes Haversine distance accurately", async () => {
    const result = await callSearchPoisTool({
      latitude: 47.4133,
      longitude: 0.9847,
      tag: "park",
    });
    const data = parseResponse<SearchPoisResponse>(result);

    // Distance from (47.4133, 0.9847) to (47.4045, 0.9712) ≈ 1.3 km
    const poi = data.pois.find((p) => p.name === "Parc des Mini-Châteaux");
    expect(poi).toBeDefined();
    expect(poi!.distance_m).toBeGreaterThan(900);
    expect(poi!.distance_m).toBeLessThan(1800);
  });

  it("returns typed error on upstream failure", async () => {
    mockServer.use(
      http.post("https://overpass-api.de/api/interpreter", () =>
        new HttpResponse(null, { status: 504, statusText: "Gateway Timeout" }),
      ),
    );
    const result = await callSearchPoisTool({
      latitude: 47.4133,
      longitude: 0.9847,
      tag: "park",
    });
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
  });
});
