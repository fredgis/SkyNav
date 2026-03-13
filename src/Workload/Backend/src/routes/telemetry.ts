import { Router } from "express";

export const telemetryRouter = Router();

// KQL proxy — will be implemented in Phase 1a (kql-client)
telemetryRouter.get("/fleet", (_req, res) => {
  res.status(501).json({ error: "KQL client not yet implemented" });
});

telemetryRouter.get("/balloon/:balloonId", (_req, res) => {
  res.status(501).json({ error: "KQL client not yet implemented" });
});
