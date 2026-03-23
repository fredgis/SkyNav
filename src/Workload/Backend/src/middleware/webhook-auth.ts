import type { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "node:crypto";

/**
 * Webhook authentication middleware.
 *
 * Validates the X-Webhook-Secret header against the configured
 * SKYNAV_WEBHOOK_SECRET environment variable using timing-safe
 * comparison to prevent side-channel attacks. Returns 401 if the
 * secret is missing or does not match.
 */
export function webhookAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const expectedSecret = process.env.SKYNAV_WEBHOOK_SECRET;

  if (!expectedSecret) {
    res.status(500).json({
      error: "Server configuration error",
      message: "SKYNAV_WEBHOOK_SECRET is not configured",
    });
    return;
  }

  const providedSecret = req.headers["x-webhook-secret"];

  if (
    !providedSecret ||
    typeof providedSecret !== "string" ||
    providedSecret.length !== expectedSecret.length ||
    !timingSafeEqual(Buffer.from(providedSecret), Buffer.from(expectedSecret))
  ) {
    res.status(401).json({
      error: "Unauthorized",
      message: "Missing or invalid X-Webhook-Secret header",
    });
    return;
  }

  next();
}
