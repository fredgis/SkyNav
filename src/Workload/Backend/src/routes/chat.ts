import { Router } from "express";
import { z } from "zod";
import { skynavAgent } from "./copilotkit.js";

const chatRouter = Router();

const ChatRequestSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().trim().min(1),
    }),
  ).min(1),
});

chatRouter.post("/", async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid chat payload" });
    return;
  }

  try {
    const reply = await skynavAgent.respond(parsed.data.messages);
    res.json({ reply });
  } catch (error) {
    console.error("[chatRouter] Failed to generate reply:", error);
    res.status(500).json({ error: "The assistant could not process the message." });
  }
});

export { chatRouter };