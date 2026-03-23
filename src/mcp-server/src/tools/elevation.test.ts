import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { ElevationResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callElevationTool(latitude: number, longitude: number) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "get-elevation",
    arguments: { latitude, longitude },
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callElevationTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("get-elevation", () => {
  it("returns elevation for valid coordinates", async () => {
    const result = await callElevationTool(47.4133, 0.9847);
    const data = parseResponse<ElevationResponse>(result);

    expect(data.elevation_m).toBe(65);
    expect(data.latitude).toBe(47.4133);
    expect(data.longitude).toBe(0.9847);
  });

  it("handles ocean coordinates (elevation ≤ 0)", async () => {
    const result = await callElevationTool(0.5, 175.0);
    const data = parseResponse<ElevationResponse>(result);
    expect(data.elevation_m).toBeLessThanOrEqual(0);
  });

  it("returns typed error on upstream failure", async () => {
    mockServer.use(
      http.get("https://api.open-elevation.com/api/v1/lookup", () =>
        new HttpResponse(null, { status: 502, statusText: "Bad Gateway" }),
      ),
    );
    const result = await callElevationTool(47.4133, 0.9847);
    const data = parseResponse<{ error: { code: string; status: number } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
    expect(data.error.status).toBe(502);
  });
});
