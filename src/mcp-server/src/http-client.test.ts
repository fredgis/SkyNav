import { describe, it, expect } from "vitest";
import { fetchJson, ApiError } from "./http-client.js";
import { http, HttpResponse } from "msw";
import { mockServer } from "../test/setup.js";

const TEST_URL = "https://test-api.example.com/data";

describe("fetchJson", () => {
  it("returns parsed JSON on success", async () => {
    mockServer.use(
      http.get(TEST_URL, () =>
        HttpResponse.json({ value: 42 }),
      ),
    );
    const result = await fetchJson<{ value: number }>(TEST_URL);
    expect(result).toEqual({ value: 42 });
  });

  it("sends default User-Agent header", async () => {
    let capturedUserAgent = "";
    mockServer.use(
      http.get(TEST_URL, ({ request }) => {
        capturedUserAgent = request.headers.get("user-agent") ?? "";
        return HttpResponse.json({ ok: true });
      }),
    );
    await fetchJson(TEST_URL);
    expect(capturedUserAgent).toBe("SkyNav/1.0 (skynav-mcp)");
  });

  it("throws ApiError with UPSTREAM_ERROR on HTTP 4xx/5xx", async () => {
    mockServer.use(
      http.get(TEST_URL, () =>
        new HttpResponse(null, { status: 503, statusText: "Service Unavailable" }),
      ),
    );
    await expect(fetchJson(TEST_URL)).rejects.toThrow(ApiError);
    try {
      await fetchJson(TEST_URL);
    } catch (err) {
      const apiErr = err as ApiError;
      expect(apiErr.code).toBe("UPSTREAM_ERROR");
      expect(apiErr.status).toBe(503);
    }
  });

  it("throws ApiError with INVALID_RESPONSE on non-JSON content-type", async () => {
    mockServer.use(
      http.get(TEST_URL, () =>
        new HttpResponse("<html>error</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );
    await expect(fetchJson(TEST_URL)).rejects.toThrow(ApiError);
    try {
      await fetchJson(TEST_URL);
    } catch (err) {
      expect((err as ApiError).code).toBe("INVALID_RESPONSE");
    }
  });

  it("throws ApiError with NETWORK_ERROR on timeout", async () => {
    mockServer.use(
      http.get(TEST_URL, async () => {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        return HttpResponse.json({ ok: true });
      }),
    );
    await expect(
      fetchJson(TEST_URL, { timeoutMs: 100 }),
    ).rejects.toThrow(ApiError);
    try {
      await fetchJson(TEST_URL, { timeoutMs: 100 });
    } catch (err) {
      expect((err as ApiError).code).toBe("NETWORK_ERROR");
    }
  });

  it("throws NETWORK_ERROR on connection refused", async () => {
    mockServer.use(
      http.get(TEST_URL, () => {
        return HttpResponse.error();
      }),
    );
    await expect(fetchJson(TEST_URL)).rejects.toThrow(ApiError);
    try {
      await fetchJson(TEST_URL);
    } catch (err) {
      expect((err as ApiError).code).toBe("NETWORK_ERROR");
    }
  });

  it("preserves HTTP status code in ApiError for 429", async () => {
    mockServer.use(
      http.get(TEST_URL, () =>
        new HttpResponse(null, { status: 429, statusText: "Too Many Requests" }),
      ),
    );
    try {
      await fetchJson(TEST_URL);
    } catch (err) {
      const apiErr = err as ApiError;
      expect(apiErr.code).toBe("UPSTREAM_ERROR");
      expect(apiErr.status).toBe(429);
    }
  });
});
