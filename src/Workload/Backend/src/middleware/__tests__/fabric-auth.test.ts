import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import type { JWTPayload } from "jose";

// ---------------------------------------------------------------------------
// Mock jose — we don't want to hit a real JWKS endpoint in unit tests.
// ---------------------------------------------------------------------------
const jwtVerifyMock = vi.fn<
  [],
  Promise<{ payload: JWTPayload; protectedHeader: Record<string, unknown> }>
>();

vi.mock("jose", () => ({
  createRemoteJWKSet: vi.fn(() => vi.fn()),
  jwtVerify: (...args: unknown[]) => jwtVerifyMock(...(args as [])),
}));

// Import AFTER mocks are registered
const { fabricAuthMiddleware } = await import("../fabric-auth.js");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockRequest(overrides: Partial<Request> = {}): Partial<Request> {
  return {
    headers: {},
    ...overrides,
  };
}

function createMockResponse(): Partial<Response> {
  const res: Partial<Response> = {
    status: vi.fn().mockReturnThis() as unknown as Response["status"],
    json: vi.fn().mockReturnThis() as unknown as Response["json"],
  };
  return res;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("fabricAuthMiddleware", () => {
  let mockNext: NextFunction;
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    mockNext = vi.fn() as unknown as NextFunction;
    jwtVerifyMock.mockReset();
    // Default production-like env
    process.env.NODE_ENV = "production";
    process.env.SKYNAV_AAD_TENANT_ID = "test-tenant-id";
    process.env.SKYNAV_AAD_CLIENT_ID = "test-client-id";
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  // -----------------------------------------------------------------------
  // Development mode (non-production)
  // -----------------------------------------------------------------------

  describe("development mode", () => {
    beforeEach(() => {
      process.env.NODE_ENV = "development";
    });

    it("skips verification and injects dev context", () => {
      const req = createMockRequest() as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(req.fabricContext).toBeDefined();
      expect(req.fabricContext?.workspaceId).toBe("dev-workspace-id");
      expect(req.fabricContext?.userId).toBe("dev-user-id");
      expect(req.fabricContext?.token).toBe("dev-token");
    });

    it("uses x-fabric-workspace-id header if provided in dev mode", () => {
      const req = createMockRequest({
        headers: { "x-fabric-workspace-id": "custom-ws-id" } as Record<
          string,
          string
        >,
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      expect(req.fabricContext?.workspaceId).toBe("custom-ws-id");
    });

    it("logs a warning in dev mode", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const req = createMockRequest() as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Development mode")
      );
      warnSpy.mockRestore();
    });
  });

  // -----------------------------------------------------------------------
  // Production mode — header validation
  // -----------------------------------------------------------------------

  describe("production mode — header checks", () => {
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

    it("rejects requests with non-Bearer Authorization", () => {
      const req = createMockRequest({
        headers: { authorization: "Basic abc123" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("returns 500 when SKYNAV_AAD_TENANT_ID is missing", async () => {
      delete process.env.SKYNAV_AAD_TENANT_ID;
      const req = createMockRequest({
        headers: { authorization: "Bearer some.valid.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      // Wait for async IIFE
      await vi.waitFor(() => {
        expect(res.status).toHaveBeenCalledWith(500);
      });
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: "Server configuration error",
        })
      );
    });

    it("returns 500 when SKYNAV_AAD_CLIENT_ID is missing", async () => {
      delete process.env.SKYNAV_AAD_CLIENT_ID;
      const req = createMockRequest({
        headers: { authorization: "Bearer some.valid.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(res.status).toHaveBeenCalledWith(500);
      });
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: "Server configuration error",
          message: "SKYNAV_AAD_CLIENT_ID is not configured",
        })
      );
    });
  });

  // -----------------------------------------------------------------------
  // Production mode — JWKS verification
  // -----------------------------------------------------------------------

  describe("production mode — JWT verification", () => {
    it("validates token and attaches fabricContext on success", async () => {
      jwtVerifyMock.mockResolvedValueOnce({
        payload: {
          iss: "https://login.microsoftonline.com/test-tenant-id/v2.0",
          aud: "test-client-id",
          oid: "user-456",
          fabric_workspace_id: "ws-123",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        protectedHeader: { alg: "RS256" },
      });

      const req = createMockRequest({
        headers: { authorization: "Bearer eyJ.valid.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(mockNext).toHaveBeenCalled();
      });

      expect(req.fabricContext).toEqual({
        workspaceId: "ws-123",
        userId: "user-456",
        token: "eyJ.valid.token",
      });
    });

    it("falls back to x-fabric-workspace-id header when claim is absent", async () => {
      jwtVerifyMock.mockResolvedValueOnce({
        payload: {
          iss: "https://login.microsoftonline.com/test-tenant-id/v2.0",
          aud: "test-client-id",
          oid: "user-789",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        protectedHeader: { alg: "RS256" },
      });

      const req = createMockRequest({
        headers: {
          authorization: "Bearer eyJ.valid.token",
          "x-fabric-workspace-id": "header-ws-id",
        },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(mockNext).toHaveBeenCalled();
      });

      expect(req.fabricContext?.workspaceId).toBe("header-ws-id");
    });

    it("rejects token when oid claim is missing", async () => {
      jwtVerifyMock.mockResolvedValueOnce({
        payload: {
          fabric_workspace_id: "ws-123",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        protectedHeader: { alg: "RS256" },
      });

      const req = createMockRequest({
        headers: { authorization: "Bearer eyJ.valid.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(res.status).toHaveBeenCalledWith(401);
      });
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("missing workspace ID or user object ID"),
        })
      );
    });

    it("rejects token when workspace ID is missing from claims and header", async () => {
      jwtVerifyMock.mockResolvedValueOnce({
        payload: {
          oid: "user-456",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        protectedHeader: { alg: "RS256" },
      });

      const req = createMockRequest({
        headers: { authorization: "Bearer eyJ.valid.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(res.status).toHaveBeenCalledWith(401);
      });
    });

    it("rejects when jwtVerify throws (invalid signature, expired, etc.)", async () => {
      jwtVerifyMock.mockRejectedValueOnce(
        new Error('"exp" claim timestamp check failed')
      );

      const req = createMockRequest({
        headers: { authorization: "Bearer eyJ.expired.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(res.status).toHaveBeenCalledWith(401);
      });
      expect(res.json).toHaveBeenCalledWith({
        error: "Unauthorized",
        message: '"exp" claim timestamp check failed',
      });
    });

    it("reads workspaceId from legacy 'workspaceId' claim", async () => {
      jwtVerifyMock.mockResolvedValueOnce({
        payload: {
          oid: "user-456",
          workspaceId: "legacy-ws-id",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        protectedHeader: { alg: "RS256" },
      });

      const req = createMockRequest({
        headers: { authorization: "Bearer eyJ.valid.token" },
      }) as Request;
      const res = createMockResponse() as Response;

      fabricAuthMiddleware(req, res, mockNext);

      await vi.waitFor(() => {
        expect(mockNext).toHaveBeenCalled();
      });

      expect(req.fabricContext?.workspaceId).toBe("legacy-ws-id");
    });
  });
});
