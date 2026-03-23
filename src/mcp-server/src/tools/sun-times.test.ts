import { describe, it, expect, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { SunTimesResponse } from "../types.js";

let tc: TestClient;
afterEach(async () => { await tc?.close(); });

async function callSunTimesTool(args: Record<string, unknown>) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "get-sun-times",
    arguments: args,
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callSunTimesTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("get-sun-times", () => {
  it("returns dawn, sunrise, solarNoon, sunset, dusk as timestamps", async () => {
    const result = await callSunTimesTool({
      latitude: 47.4133,
      longitude: 0.9847,
      date: "2026-03-05",
    });
    const data = parseResponse<SunTimesResponse>(result);

    expect(data.dawn).toBeDefined();
    expect(data.sunrise).toBeDefined();
    expect(data.solarNoon).toBeDefined();
    expect(data.sunset).toBeDefined();
    expect(data.dusk).toBeDefined();
  });

  it("maintains chronological order dawn < sunrise < solarNoon < sunset < dusk", async () => {
    const result = await callSunTimesTool({
      latitude: 47.4133,
      longitude: 0.9847,
      date: "2026-03-05",
    });
    const data = parseResponse<SunTimesResponse>(result);

    const times = [data.dawn, data.sunrise, data.solarNoon, data.sunset, data.dusk]
      .map((t) => new Date(t).getTime());

    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThan(times[i - 1]!);
    }
  });

  it("defaults date to today when not provided", async () => {
    const result = await callSunTimesTool({
      latitude: 47.4133,
      longitude: 0.9847,
    });
    const data = parseResponse<SunTimesResponse>(result);
    expect(data.sunrise).toBeDefined();
  });

  it("returns typed error on upstream failure", async () => {
    mockServer.use(
      http.get("https://api.sunrise-sunset.org/json", () =>
        new HttpResponse(null, { status: 500, statusText: "Internal Server Error" }),
      ),
    );
    const result = await callSunTimesTool({
      latitude: 47.4133,
      longitude: 0.9847,
    });
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
  });
});
