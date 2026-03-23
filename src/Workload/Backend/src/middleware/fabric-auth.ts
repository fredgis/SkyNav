import type { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTPayload, JWTVerifyGetKey } from "jose";

export interface FabricContext {
  workspaceId: string;
  userId: string;
  token: string;
}

declare global {
  namespace Express {
    interface Request {
      fabricContext?: FabricContext;
    }
  }
}

// ---------------------------------------------------------------------------
// JWKS configuration — cached per tenant so the key set is fetched once and
// then refreshed automatically by jose when keys rotate.
// NOTE: Changing SKYNAV_AAD_TENANT_ID requires a process restart — the
// cached JWKS is bound to the tenant URL resolved on first request.
// ---------------------------------------------------------------------------
let cachedJWKS: JWTVerifyGetKey | undefined;

function getJWKS(): JWTVerifyGetKey {
  if (cachedJWKS) return cachedJWKS;

  const tenantId = process.env.SKYNAV_AAD_TENANT_ID;
  if (!tenantId) {
    throw new Error(
      "SKYNAV_AAD_TENANT_ID environment variable is not configured"
    );
  }

  const jwksUrl = new URL(
    `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`
  );

  cachedJWKS = createRemoteJWKSet(jwksUrl);
  return cachedJWKS;
}

/** Valid issuers for the configured tenant. */
function getExpectedIssuers(tenantId: string): string[] {
  return [
    `https://login.microsoftonline.com/${tenantId}/v2.0`,
    `https://sts.windows.net/${tenantId}/`,
  ];
}

/**
 * Extract the workspace ID from JWT claims, falling back to the
 * `x-fabric-workspace-id` request header if not present in the token.
 */
function extractWorkspaceId(
  payload: JWTPayload,
  req: Request
): string | undefined {
  const fromClaims =
    (payload["fabric_workspace_id"] as string | undefined) ??
    (payload["workspaceId"] as string | undefined);

  if (fromClaims) return fromClaims;

  const fromHeader = req.headers["x-fabric-workspace-id"];
  if (typeof fromHeader === "string" && fromHeader.length > 0) {
    return fromHeader;
  }

  return undefined;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

/**
 * Fabric token validation middleware.
 *
 * In production the incoming Bearer token is cryptographically verified
 * against the Azure AD / Entra ID JWKS endpoint — signature, issuer,
 * audience, and expiry are all validated by `jose.jwtVerify()`.
 *
 * In development (`NODE_ENV === 'development'`) a permissive stub context is
 * injected so that local development works without real tokens. A warning is
 * logged on every request to make this visible.
 */
export function fabricAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (process.env.NODE_ENV === "development") {
    // In dev mode, forward the real Bearer token if provided.
    // This allows upstream API calls (Fabric IQ, KQL) to work with
    // the user's real identity when running inside the Fabric iframe.
    const authHeader = req.headers.authorization;
    const realToken =
      authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : undefined;

    console.warn(
      "[fabric-auth] ⚠️  Development mode — skipping JWT verification. " +
        (realToken
          ? "Forwarding provided Bearer token."
          : "Using stub dev-token (upstream APIs will fail).") +
        " Do NOT use this in production."
    );
    req.fabricContext = {
      workspaceId:
        (req.headers["x-fabric-workspace-id"] as string | undefined) ??
        "dev-workspace-id",
      userId: "dev-user-id",
      token: realToken ?? "dev-token",
    };
    next();
    return;
  }

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Unauthorized",
      message: "Missing or invalid Authorization header",
    });
    return;
  }

  const token = authHeader.substring(7);

  // Perform async JWT verification inside an IIFE so Express middleware
  // signature stays synchronous (`void` return).
  void (async () => {
    try {
      const tenantId = process.env.SKYNAV_AAD_TENANT_ID;
      if (!tenantId) {
        res.status(500).json({
          error: "Server configuration error",
          message: "SKYNAV_AAD_TENANT_ID is not configured",
        });
        return;
      }

      const clientId = process.env.SKYNAV_AAD_CLIENT_ID;
      if (!clientId) {
        res.status(500).json({
          error: "Server configuration error",
          message: "SKYNAV_AAD_CLIENT_ID is not configured",
        });
        return;
      }

      const JWKS = getJWKS();
      const expectedIssuers = getExpectedIssuers(tenantId);

      const { payload } = await jwtVerify(token, JWKS, {
        issuer: expectedIssuers,
        audience: clientId,
      });

      const workspaceId = extractWorkspaceId(payload, req);
      const userId = payload["oid"] as string | undefined;

      if (!workspaceId || !userId) {
        res.status(401).json({
          error: "Unauthorized",
          message:
            "Invalid token claims: missing workspace ID or user object ID (oid)",
        });
        return;
      }

      req.fabricContext = { workspaceId, userId, token };
      next();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to validate token";
      res.status(401).json({ error: "Unauthorized", message });
    }
  })();
}
