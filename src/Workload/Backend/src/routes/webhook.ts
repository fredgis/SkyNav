import { Router } from "express";
import { broadcastAlert } from "../session-registry.js";
import { z } from "zod";

export const webhookRouter = Router();

const ActivatorPayloadSchema = z.object({
  balloon_id: z.string().min(1).regex(/^[A-Za-z0-9_-]+$/),
  rule_name: z.string().min(1),
  severity: z.enum(["info", "warning", "critical"]),
  payload: z.record(z.string(), z.unknown()).default({}),
});

// Fabric Activator webhook handler — Powers Scenario 3 auto-rerouting
webhookRouter.post("/activator", (req, res) => {
  const parsed = ActivatorPayloadSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Bad request",
      message: "Invalid webhook payload",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { balloon_id, rule_name, severity, payload } = parsed.data;

  console.log(
    `[Activator] Alert received: ${rule_name} on ${balloon_id} (${severity})`
  );

  const sentCount = broadcastAlert({
    balloon_id,
    rule_name,
    severity,
    payload,
    timestamp: new Date().toISOString(),
  });
  console.log(`[Activator] Broadcasted to ${sentCount} sessions`);

  res.json({
    status: "received",
    balloon_id,
    rule_name,
    severity,
    timestamp: new Date().toISOString(),
  });
});
