/** Error response helpers for MCP tool error formatting. */

/** Typed error codes for all tool failures. */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UPSTREAM_ERROR"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "MISSING_CREDENTIAL";

/** Structured error payload matching ToolError interface. */
export interface ErrorPayload {
  error: {
    code: ErrorCode;
    message: string;
    status?: number;
  };
}

/**
 * Create an MCP-formatted error response.
 * Returns { content: [{ type: "text", text: JSON.stringify(error) }] }
 */
export function makeErrorResponse(
  code: ErrorCode,
  message: string,
  status?: number,
): { content: Array<{ type: "text"; text: string }> } {
  const payload: ErrorPayload = {
    error: { code, message, ...(status !== undefined && { status }) },
  };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
  };
}
