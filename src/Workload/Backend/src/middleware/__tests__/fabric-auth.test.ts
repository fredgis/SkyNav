import { describe, it, expect, beforeEach, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { fabricAuthMiddleware } from "../fabric-auth.js";

function createMockRequest(authHeader?: string): Partial<Request> {
  return {
    headers: authHeader ? { authorization: authHeader } : {},
  };
}

function createMockResponse(): Partial<Response> {
  const res: Partial<Response> = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res;
}

describe("fabricAuthMiddleware", () => {
  let mockNext: NextFunction;

  beforeEach(() => {
    mockNext = vi.fn();
    delete process.env.NODE_ENV;
  });

  it("validates token and adds fabricContext to request", () => {
    const token = createMockToken({ workspaceId: "ws-123", oid: "user-456" });
    const req = createMockRequest(`Bearer ${token}`) as Request;
    const res = createMockResponse() as Response;

    fabricAuthMiddleware(req, res, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(req.fabricContext).toBeDefined();
    expect(req.fabricContext?.workspaceId).toBe("ws-123");
    expect(req.fabricContext?.userId).toBe("user-456");
    expect(req.fabricContext?.token).toBe(token);
  });

  it("rejects requests with invalid token", () => {
    const req = createMockRequest("Bearer invalid-token") as Request;
    const res = createMockResponse() as Response;

    fabricAuthMiddleware(req, res, mockNext);

    expect(mockNext).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: "Unauthorized",
      message: "Failed to validate token",
    });
  });

  it("rejects requests without Authorization header", () => {
    const req = createMockRequest() as Request;
    const res = createMockResponse() as Response;

    fabricAuthMiddleware(req, res, mockNext);

    expect(mockNext).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: "Unauthorized",
      message: "Missing or invalid Authorization header",
    });
  });

  it("rejects token with missing claims", () => {
    const token = createMockToken({ workspaceId: "ws-123" }); // Missing oid
    const req = createMockRequest(`Bearer ${token}`) as Request;
    const res = createMockResponse() as Response;

    fabricAuthMiddleware(req, res, mockNext);

    expect(mockNext).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: "Unauthorized",
      message: "Invalid token claims",
    });
  });

  it("skips validation in development mode", () => {
    process.env.NODE_ENV = "development";
    const req = createMockRequest() as Request;
    const res = createMockResponse() as Response;

    fabricAuthMiddleware(req, res, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(req.fabricContext).toBeDefined();
    expect(req.fabricContext?.workspaceId).toBe("dev-workspace-id");
    expect(req.fabricContext?.userId).toBe("dev-user-id");
  });
});

// Helper to create a mock JWT token
function createMockToken(claims: Record<string, unknown>): string {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
  const encodedPayload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = "mock-signature";
  return `${encodedHeader}.${encodedPayload}.${signature}`;
}
