/**
 * SkyNavAgent — AG-UI compatible agent backed by Azure OpenAI.
 *
 * Extends @ag-ui/client's AbstractAgent and implements run() to stream
 * chat completions from Azure OpenAI. Translates OpenAI streaming chunks
 * into AG-UI protocol events so CopilotKit React hooks (useCoAgent) work.
 *
 * Architecture:
 *   CopilotKit React → CopilotRuntime → SkyNavAgent → Azure OpenAI → LLM
 *
 * Event mapping (OpenAI stream → AG-UI):
 *   chunk.choices[0].delta.content → TEXT_MESSAGE_CONTENT (streaming)
 *   stream start                   → TEXT_MESSAGE_START
 *   stream end                     → TEXT_MESSAGE_END + RUN_FINISHED
 */

import { AbstractAgent, EventType } from "@ag-ui/client";
import type { RunAgentInput, BaseEvent } from "@ag-ui/client";
import { Observable } from "rxjs";
import type { AzureOpenAI } from "openai";

// Set of already-processed user messages to avoid duplicate runs
const _processedMessages = new Set<string>();

export interface SkyNavAgentConfig {
  openai: AzureOpenAI;
  model: string;
  systemPrompt: string;
}

export class SkyNavAgent extends AbstractAgent {
  private openai: AzureOpenAI;
  private modelName: string;
  private systemPrompt: string;

  constructor(config: SkyNavAgentConfig) {
    super({
      agentId: "skynav_agent",
      description:
        "SkyNav — AI assistant for hot air balloon fleet management in the Loire Valley",
      initialState: {
        selectedBalloonId: null,
        fleetData: [],
        activeAlerts: [],
        mapCenter: null,
        mapZoom: null,
        weatherLayers: {
          radar: false,
          wind: false,
          temperature: false,
          clouds: false,
        },
        activeTab: "map",
      },
    });
    this.openai = config.openai;
    this.modelName = config.model;
    this.systemPrompt = config.systemPrompt;
  }

  run(input: RunAgentInput): Observable<BaseEvent> {
    return new Observable<BaseEvent>((subscriber) => {
      const userMsg = this.extractUserMessage(input);
      const runId = input.runId ?? crypto.randomUUID();
      const threadId = input.threadId ?? crypto.randomUUID();
      const ts = Date.now();

      // Skip suggestion/duplicate requests
      const shouldSkip =
        userMsg.startsWith("Suggest what the user could say next") ||
        _processedMessages.has(userMsg);

      if (shouldSkip) {
        console.log(
          `[SkyNavAgent] Skipping: "${userMsg.slice(0, 50)}…"`,
        );
        subscriber.next({
          type: EventType.RUN_STARTED,
          runId,
          threadId,
          timestamp: ts,
          rawEvent: {},
        } as BaseEvent);
        subscriber.next({
          type: EventType.RUN_FINISHED,
          runId,
          threadId,
          timestamp: ts,
          rawEvent: {},
        } as BaseEvent);
        subscriber.complete();
        return;
      }

      _processedMessages.add(userMsg);

      this.streamChat(input, subscriber).catch((err) => {
        console.error("[SkyNavAgent] Fatal error:", err);
        subscriber.next({
          type: EventType.RUN_ERROR,
          message: err instanceof Error ? err.message : String(err),
          timestamp: Date.now(),
          rawEvent: {},
        } as BaseEvent);
        subscriber.complete();
      });
    });
  }

  // ── Core: stream Azure OpenAI → AG-UI events ───────────────────────────

  private async streamChat(
    input: RunAgentInput,
    subscriber: import("rxjs").Subscriber<BaseEvent>,
  ) {
    const runId = input.runId ?? crypto.randomUUID();
    const threadId = input.threadId ?? crypto.randomUUID();
    const messageId = crypto.randomUUID();

    const emit = (partial: Record<string, unknown>) =>
      subscriber.next({
        timestamp: Date.now(),
        rawEvent: {},
        ...partial,
      } as BaseEvent);

    // 1) RUN_STARTED
    emit({ type: EventType.RUN_STARTED, runId, threadId });

    // 2) Build OpenAI messages array
    const messages: Array<{
      role: "system" | "user" | "assistant";
      content: string;
    }> = [{ role: "system", content: this.systemPrompt }];

    for (const msg of input.messages ?? []) {
      if (msg.role === "user" || msg.role === "assistant") {
        messages.push({
          role: msg.role as "user" | "assistant",
          content: (msg as Record<string, unknown>).content as string ?? "",
        });
      }
    }

    // 3) Call Azure OpenAI streaming
    const stream = await this.openai.chat.completions.create({
      model: this.modelName,
      messages,
      stream: true,
    });

    // 4) TEXT_MESSAGE_START
    emit({
      type: EventType.TEXT_MESSAGE_START,
      messageId,
      role: "assistant",
    });

    // 5) Stream chunks → TEXT_MESSAGE_CONTENT
    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) {
        emit({
          type: EventType.TEXT_MESSAGE_CONTENT,
          messageId,
          delta,
        });
      }
    }

    // 6) TEXT_MESSAGE_END
    emit({ type: EventType.TEXT_MESSAGE_END, messageId });

    // 7) RUN_FINISHED
    emit({ type: EventType.RUN_FINISHED, runId, threadId });

    subscriber.complete();
  }

  // ── Helpers ────────────────────────────────────────────────────────────

  private extractUserMessage(input: RunAgentInput): string {
    const messages = input.messages ?? [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]!;
      if (msg.role === "user") {
        return (msg as Record<string, unknown>).content as string ?? "";
      }
    }
    return "Hello";
  }

  clone(): SkyNavAgent {
    return new SkyNavAgent({
      openai: this.openai,
      model: this.modelName,
      systemPrompt: this.systemPrompt,
    });
  }
}
