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
    // In a real implementation, validate the JWT token against Azure AD / Entra ID
    // For now, we'll extract basic claims from the token payload
    const claims = parseJwt(token);

    if (!claims.workspaceId || !claims.oid) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Invalid token claims",
      });
      return;
    }

    req.fabricContext = {
      workspaceId: claims.workspaceId as string,
      userId: claims.oid as string,
      token,
    };

    next();
  } catch (error) {
    res.status(401).json({
      error: "Unauthorized",
      message: "Failed to validate token",
    });
  }
}

function parseJwt(token: string): Record<string, unknown> {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) {
      throw new Error("Invalid token format");
    }
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      Buffer.from(base64, "base64")
        .toString()
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload) as Record<string, unknown>;
  } catch (error) {
    throw new Error("Failed to parse JWT");
  }
}
