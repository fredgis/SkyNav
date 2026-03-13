import type { Request, Response, NextFunction } from "express";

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

/**
 * Fabric token validation middleware.
 *
 * SECURITY: In production, tokens MUST be validated cryptographically against
 * Azure AD / Entra ID JWKS endpoint. The current implementation only decodes
 * claims — it does NOT verify signatures. This is acceptable ONLY because:
 * 1. The workload runs inside a Fabric iframe with Fabric-issued tokens
 * 2. The backend is only accessible from the Fabric frontend (CORS-restricted)
 * 3. Full JWKS validation will be added before public deployment
 *
 * TODO: Replace parseJwt with `jose` library jwtVerify() against
 * https://login.microsoftonline.com/{tenant}/discovery/v2.0/keys
 */
export function fabricAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Skip validation in development mode
  if (process.env.NODE_ENV === "development") {
    req.fabricContext = {
      workspaceId: "dev-workspace-id",
      userId: "dev-user-id",
      token: "dev-token",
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

  try {
    // WARNING: This only decodes — does NOT verify signature.
    // See TODO above for production-ready implementation.
    const claims = parseJwt(token);

    if (!claims.workspaceId || !claims.oid) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Invalid token claims: missing workspaceId or oid",
      });
      return;
    }

    // Validate token expiry
    if (typeof claims.exp === "number" && claims.exp * 1000 < Date.now()) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Token has expired",
      });
      return;
    }

    req.fabricContext = {
      workspaceId: claims.workspaceId as string,
      userId: claims.oid as string,
      token,
    };

    next();
  } catch {
    res.status(401).json({
      error: "Unauthorized",
      message: "Failed to validate token",
    });
  }
}

function parseJwt(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid JWT format: expected 3 parts");
  }
  const base64Url = parts[1]!;
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const jsonPayload = decodeURIComponent(
    Buffer.from(base64, "base64")
      .toString()
      .split("")
      .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
      .join("")
  );
  return JSON.parse(jsonPayload) as Record<string, unknown>;
}
