import { Router } from "express";
import { broadcastAlert } from "../session-registry.js";

export const webhookRouter = Router();

// Fabric Activator webhook handler — Powers Scenario 3 auto-rerouting
webhookRouter.post("/activator", (req, res) => {
  const { balloon_id, rule_name, severity, payload } = req.body as {
    balloon_id: string;
    rule_name: string;
    severity: string;
    payload: Record<string, unknown>;
  };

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
