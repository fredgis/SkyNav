import { Router } from "express";

export const copilotKitRouter = Router();

// AG-UI SSE endpoint — will be implemented in Phase 2 (agui-bridge)
copilotKitRouter.post("/", (_req, res) => {
  res.status(501).json({ error: "AG-UI bridge not yet implemented" });
});
