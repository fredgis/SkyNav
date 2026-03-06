import { describe, it, expect, vi, afterEach } from "vitest";
import { createTestClient, type TestClient } from "../../test/helpers.js";
import { mockServer } from "../../test/setup.js";
import { http, HttpResponse } from "msw";
import type { NotamResponse } from "../types.js";

const validArgs = {
  minLatitude: 47.0,
  maxLatitude: 47.5,
  minLongitude: 0.5,
  maxLongitude: 1.5,
  startDate: "2026-03-05",
  endDate: "2026-03-06",
};

let tc: TestClient;
afterEach(async () => { await tc?.close(); vi.unstubAllEnvs(); });

async function callNotamsTool(args: Record<string, unknown>) {
  tc = await createTestClient();
  return tc.client.callTool({
    name: "get-notams",
    arguments: args,
  });
}

function parseResponse<T>(result: Awaited<ReturnType<typeof callNotamsTool>>): T {
  const content = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content[0]!.text) as T;
}

describe("get-notams", () => {
  it("returns list of NOTAMs with required fields", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "test-key");
    const result = await callNotamsTool(validArgs);
    const data = parseResponse<NotamResponse>(result);

    expect(data.notams).toHaveLength(1);
    expect(data.notams[0]).toMatchObject({
      id: "A0123/26",
      text: "TEMPORARY FLIGHT RESTRICTION - AIRSHOW",
      effectiveStart: "2026-03-05T06:00:00Z",
      effectiveEnd: "2026-03-05T18:00:00Z",
      location: "LFOT Amboise",
    });
  });

  it("returns empty list when no active NOTAMs (not an error)", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "test-key");
    mockServer.use(
      http.get("https://external-api.faa.gov/notamapi/v1/notams", () =>
        HttpResponse.json({ items: [], totalCount: 0 }),
      ),
    );
    const result = await callNotamsTool(validArgs);
    const data = parseResponse<NotamResponse>(result);
    expect(data.notams).toEqual([]);
  });

  it("returns MISSING_CREDENTIAL when SKYNAV_FAA_API_KEY is not set", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "");
    const result = await callNotamsTool(validArgs);
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("MISSING_CREDENTIAL");
  });

  it("rejects bounding box with min > max", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "test-key");
    const result = await callNotamsTool({
      ...validArgs,
      minLatitude: 48.0,
      maxLatitude: 47.0,
    });
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects bounding box diagonal > 500 km", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "test-key");
    const result = await callNotamsTool({
      ...validArgs,
      minLatitude: 40.0,
      maxLatitude: 50.0,
      minLongitude: -5.0,
      maxLongitude: 10.0,
    });
    const data = parseResponse<{ error: { code: string } }>(result);
    expect(data.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns UPSTREAM_ERROR on expired/invalid API key (401)", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "invalid-key");
    mockServer.use(
      http.get("https://external-api.faa.gov/notamapi/v1/notams", () =>
        new HttpResponse(null, { status: 401, statusText: "Unauthorized" }),
      ),
    );
    const result = await callNotamsTool(validArgs);
    const data = parseResponse<{ error: { code: string; status: number } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
    expect(data.error.status).toBe(401);
  });

  it("returns UPSTREAM_ERROR on forbidden API key (403)", async () => {
    vi.stubEnv("SKYNAV_FAA_API_KEY", "revoked-key");
    mockServer.use(
      http.get("https://external-api.faa.gov/notamapi/v1/notams", () =>
        new HttpResponse(null, { status: 403, statusText: "Forbidden" }),
      ),
    );
    const result = await callNotamsTool(validArgs);
    const data = parseResponse<{ error: { code: string; status: number } }>(result);
    expect(data.error.code).toBe("UPSTREAM_ERROR");
    expect(data.error.status).toBe(403);
  });
});
