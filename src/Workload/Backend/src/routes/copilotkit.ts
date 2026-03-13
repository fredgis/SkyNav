import { Router, Request, Response } from "express";
import { CopilotSDKAgent } from "../../../Frontend/src/lib/copilot-sdk-agent";

export const copilotKitRouter = Router();

// AG-UI SSE endpoint — streams CopilotKit events from Copilot SDK
copilotKitRouter.post("/", async (req: Request, res: Response) => {
  try {
    const { message, threadId, state } = req.body;

    if (!message || typeof message !== "string") {
      res.status(400).json({ error: "Missing or invalid 'message' field" });
      return;
    }

    // Set up SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    // Create/reuse agent instance
    const agent = new CopilotSDKAgent({
      agentId: "skynav_agent",
      model: process.env.COPILOT_MODEL || "gpt-4o-mini",
    });

    // Prepare run input
    const runInput = {
      messages: [{ role: "user" as const, content: message }],
      threadId: threadId || crypto.randomUUID(),
      runId: crypto.randomUUID(),
      state: state || agent.initialState,
    };

    // Subscribe to event stream
    const eventStream = agent.run(runInput);
    let completed = false;

    const subscription = eventStream.subscribe({
      next: (event) => {
        if (!completed) {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      },
      error: (err) => {
        console.error("[CopilotKit SSE] Error:", err);
        completed = true;
        const errorEvent = {
          type: "RUN_ERROR",
          message: err instanceof Error ? err.message : String(err),
          timestamp: Date.now(),
          rawEvent: {},
        };
        res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
        res.end();
      },
      complete: () => {
        console.log("[CopilotKit SSE] Stream complete");
        completed = true;
        res.end();
      },
    });

    // Handle client disconnect
    req.on("close", () => {
      console.log("[CopilotKit SSE] Client disconnected");
      completed = true;
      try { subscription.unsubscribe(); } catch { /* already closed */ }
    });
  } catch (err) {
    console.error("[CopilotKit SSE] Fatal error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        error: "Internal server error",
        details: err instanceof Error ? err.message : String(err),
      });
    } else {
      const errorEvent = {
        type: "RUN_ERROR",
        message: err instanceof Error ? err.message : String(err),
        timestamp: Date.now(),
        rawEvent: {},
      };
      res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
      res.end();
    }
  }
});
