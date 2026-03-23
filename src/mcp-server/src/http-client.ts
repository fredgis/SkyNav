/** Shared HTTP client with consistent error handling for all external API calls. */

/** Custom error class for API failures with typed information. */
export class ApiError extends Error {
  readonly code: "UPSTREAM_ERROR" | "NETWORK_ERROR" | "INVALID_RESPONSE";
  readonly status?: number;

  constructor(
    code: "UPSTREAM_ERROR" | "NETWORK_ERROR" | "INVALID_RESPONSE",
    message: string,
    status?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export interface FetchOptions {
  headers?: Record<string, string>;
  method?: string;
  body?: string;
  timeoutMs?: number;
}

const DEFAULT_USER_AGENT = "SkyNav/1.0 (skynav-mcp)";
const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Fetch JSON from a URL with consistent error handling.
 * Adds User-Agent header, validates JSON content-type, and wraps errors.
 */
export async function fetchJson<T>(
  url: string,
  options?: FetchOptions,
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const headers: Record<string, string> = {
    "User-Agent": DEFAULT_USER_AGENT,
    ...options?.headers,
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: options?.method ?? "GET",
      headers,
      body: options?.body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new ApiError("NETWORK_ERROR", `Request timed out after ${timeoutMs}ms`);
    }
    throw new ApiError(
      "NETWORK_ERROR",
      `Network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!response.ok) {
    throw new ApiError(
      "UPSTREAM_ERROR",
      `HTTP ${response.status}: ${response.statusText}`,
      response.status,
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(
      "INVALID_RESPONSE",
      `Expected JSON but received content-type: ${contentType}`,
    );
  }

  return (await response.json()) as T;
}
