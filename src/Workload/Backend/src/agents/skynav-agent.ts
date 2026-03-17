/**
 * SkyNavAgent — AG-UI compatible agent backed by Azure OpenAI with tool calling.
 *
 * Extends @ag-ui/client's AbstractAgent and implements run() to stream
 * chat completions from Azure OpenAI. When the model invokes a tool
 * (get_fleet_status, get_balloon_detail), the agent executes it via KQL
 * and feeds results back to the model for a final answer.
 *
 * Architecture:
 *   CopilotKit React → CopilotRuntime → SkyNavAgent → Azure OpenAI ⇄ KQL
 */

import { AbstractAgent, EventType } from "@ag-ui/client";
import type { RunAgentInput, BaseEvent } from "@ag-ui/client";
import { Observable } from "rxjs";
import type { AzureOpenAI } from "openai";
import type {
  ChatCompletionTool,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import { executeKql } from "../lib/kql-client.js";

// ── OpenAI Tool Definitions ─────────────────────────────────────────────────

const TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "get_fleet_status",
      description:
        "Get the current position and status of all balloons in the fleet (latest telemetry per balloon).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_balloon_detail",
      description:
        "Get the last 100 telemetry records for a specific balloon (includes altitude, speed, propane, wind, position history).",
      parameters: {
        type: "object",
        properties: {
          balloon_id: {
            type: "string",
            description: "Balloon identifier, e.g. B-001",
          },
        },
        required: ["balloon_id"],
      },
    },
  },
];

// ── Tool Execution ──────────────────────────────────────────────────────────

async function executeTool(
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  try {
    switch (name) {
      case "get_fleet_status": {
        const balloons = await executeKql(`
          balloon_telemetry
          | summarize arg_max(timestamp, *) by balloon_id
          | project balloon_id, timestamp, latitude, longitude, altitude_m,
                    heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg,
                    temperature_c, propane_level_pct, passenger_count,
                    flight_phase, pilot_name
          | order by balloon_id asc
        `);
        return JSON.stringify({ balloons, count: balloons.length });
      }

      case "get_balloon_detail": {
        const balloonId = String(args.balloon_id ?? "");
        if (!/^[A-Za-z0-9_-]+$/.test(balloonId)) {
          return JSON.stringify({ error: "Invalid balloon_id format" });
        }
        const records = await executeKql(`
          balloon_telemetry
          | where balloon_id == "${balloonId}"
          | order by timestamp desc
          | take 100
          | project balloon_id, timestamp, latitude, longitude, altitude_m,
                    heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg,
                    temperature_c, propane_level_pct, passenger_count,
                    flight_phase, pilot_name
        `);
        return JSON.stringify({ records, count: records.length });
      }

      default:
        return JSON.stringify({ error: `Unknown tool: ${name}` });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[SkyNavAgent] Tool ${name} failed:`, msg);
    return JSON.stringify({ error: msg });
  }
}

// ── Agent ────────────────────────────────────────────────────────────────────

export interface SkyNavAgentConfig {
  openai: AzureOpenAI;
  model: string;
  systemPrompt: string;
}

const _processedMessages = new Set<string>();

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
        weatherLayers: { radar: false, wind: false, temperature: false, clouds: false },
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
        console.log(`[SkyNavAgent] Skipping: "${userMsg.slice(0, 50)}…"`);
        subscriber.next({ type: EventType.RUN_STARTED, runId, threadId, timestamp: ts, rawEvent: {} } as BaseEvent);
        subscriber.next({ type: EventType.RUN_FINISHED, runId, threadId, timestamp: ts, rawEvent: {} } as BaseEvent);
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

  // ── Core: multi-turn chat with tool calling ──────────────────────────────

  private async streamChat(
    input: RunAgentInput,
    subscriber: import("rxjs").Subscriber<BaseEvent>,
  ) {
    const runId = input.runId ?? crypto.randomUUID();
    const threadId = input.threadId ?? crypto.randomUUID();

    const emit = (partial: Record<string, unknown>) =>
      subscriber.next({ timestamp: Date.now(), rawEvent: {}, ...partial } as BaseEvent);

    emit({ type: EventType.RUN_STARTED, runId, threadId });

    // Build messages
    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: this.systemPrompt },
    ];

    for (const msg of input.messages ?? []) {
      if (msg.role === "user" || msg.role === "assistant") {
        messages.push({
          role: msg.role as "user" | "assistant",
          content: (msg as Record<string, unknown>).content as string ?? "",
        });
      }
    }

    // Tool-call loop: keep calling OpenAI until we get a text response (max 5 rounds)
    const MAX_TOOL_ROUNDS = 5;
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await this.openai.chat.completions.create({
        model: this.modelName,
        messages,
        tools: TOOLS,
        stream: false, // non-streaming for tool call detection
      });

      const choice = response.choices[0];
      if (!choice) break;

      const assistantMsg = choice.message;
      const toolCalls = assistantMsg.tool_calls;

      if (toolCalls && toolCalls.length > 0) {
        // Add assistant message with tool calls to history
        messages.push(assistantMsg);

        // Execute each tool call
        for (const tc of toolCalls) {
          const toolName = tc.function.name;
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(tc.function.arguments || "{}");
          } catch { /* empty args */ }

          console.log(`[SkyNavAgent] Tool call: ${toolName}(${JSON.stringify(args)})`);

          // Emit AG-UI tool events
          emit({ type: EventType.TOOL_CALL_START, toolCallId: tc.id, toolCallName: toolName, parentMessageId: runId });
          emit({ type: EventType.TOOL_CALL_ARGS, toolCallId: tc.id, delta: tc.function.arguments || "{}" });

          const result = await executeTool(toolName, args);

          emit({ type: EventType.TOOL_CALL_END, toolCallId: tc.id });

          // Add tool result to messages
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: result,
          });
        }
        // Loop back for next OpenAI call with tool results
        continue;
      }

      // No tool calls — stream the final text response
      if (assistantMsg.content) {
        const messageId = crypto.randomUUID();
        emit({ type: EventType.TEXT_MESSAGE_START, messageId, role: "assistant" });

        // Stream the final response for better UX
        const finalStream = await this.openai.chat.completions.create({
          model: this.modelName,
          messages,
          stream: true,
        });

        for await (const chunk of finalStream) {
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            emit({ type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta });
          }
        }

        emit({ type: EventType.TEXT_MESSAGE_END, messageId });
      }
      break; // Done
    }

    emit({ type: EventType.RUN_FINISHED, runId, threadId });
    subscriber.complete();
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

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
