import { Router, Request, Response } from "express";
import { CopilotSDKAgent } from "../agents/copilot-sdk-agent.js";
import { registerSession, unregisterSession } from "../session-registry.js";
import { INITIAL_AGENT_STATE } from "../shared-types.js";

export const copilotKitRouter = Router();

// AG-UI SSE endpoint — streams CopilotKit events from Copilot SDK
copilotKitRouter.post("/", async (req: Request, res: Response) => {
  const sessionId = crypto.randomUUID();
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

    const resolvedThreadId = threadId || crypto.randomUUID();

    // Register this SSE connection for webhook alert broadcasting
    registerSession(sessionId, res, resolvedThreadId);

    // Create/reuse agent instance
    const agent = new CopilotSDKAgent({
      agentId: "skynav_agent",
      endpoint: process.env.SKYNAV_AZURE_OPENAI_ENDPOINT || "https://fgiai.openai.azure.com/openai/v1/",
      model: process.env.SKYNAV_AZURE_OPENAI_MODEL || "gpt-5.2",
    });

    // Prepare run input
    const runInput = {
      messages: [{ role: "user" as const, content: message, id: crypto.randomUUID() }],
      threadId: resolvedThreadId,
      runId: crypto.randomUUID(),
      tools: [] as { name: string; description: string; parameters: unknown }[],
      context: [] as { description: string; value: string }[],
      state: state || INITIAL_AGENT_STATE,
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
        unregisterSession(sessionId);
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
        unregisterSession(sessionId);
        res.end();
      },
    });

    // Handle client disconnect
    req.on("close", () => {
      console.log("[CopilotKit SSE] Client disconnected");
      completed = true;
      unregisterSession(sessionId);
      try { subscription.unsubscribe(); } catch { /* already closed */ }
    });
  } catch (err) {
    console.error("[CopilotKit SSE] Fatal error:", err);
    unregisterSession(sessionId);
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
