/**
 * CopilotSDKAgent — AG-UI compatible agent for SkyNav fleet management.
 *
 * This agent extends @ag-ui/client's AbstractAgent and implements the run()
 * method using @github/copilot-sdk's CopilotClient. It translates Copilot SDK
 * session events into AG-UI protocol events (SSE) so CopilotKit React hooks
 * continue working unchanged.
 *
 * Architecture:
 *   CopilotKit React → CopilotRuntime → CopilotSDKAgent → Copilot CLI → LLM
 *
 * Event mapping (Copilot SDK → AG-UI):
 *   assistant.message_delta → TEXT_MESSAGE_CONTENT (streaming)
 *   assistant.message       → TEXT_MESSAGE_CONTENT (fallback, non-streaming)
 *   tool.execution_start    → TOOL_CALL_START + TOOL_CALL_ARGS
 *   tool.execution_complete → TOOL_CALL_END + STATE_DELTA
 *   session.idle            → TEXT_MESSAGE_END + RUN_FINISHED
 *   session.error           → RUN_ERROR
 */

import { AbstractAgent, EventType } from "@ag-ui/client";
import type { RunAgentInput, BaseEvent } from "@ag-ui/core";
import { Observable } from "rxjs";
import { CopilotClient, approveAll } from "@github/copilot-sdk";
import { DefaultAzureCredential, getBearerTokenProvider } from "@azure/identity";
import { INITIAL_AGENT_STATE } from "../shared-types.js";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

// ── ESM path resolution ─────────────────────────────────────────────────────

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ── SkyNav System Prompt ────────────────────────────────────────────────────

const SKYNAV_SYSTEM_PROMPT = readFileSync(
  join(__dirname, "..", "..", "..", "..", "AGENTS.md"),
  "utf-8"
);

// ── MCP Server Configuration ────────────────────────────────────────────────

interface MCPServerConfig {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

let _mcpServersCache: Record<string, MCPServerConfig> | null = null;

function loadMCPServers(): Record<string, MCPServerConfig> {
  if (_mcpServersCache) return _mcpServersCache;
  const mcpConfigPath = join(__dirname, "..", "..", "..", "..", "mcp.json");
  _mcpServersCache = JSON.parse(readFileSync(mcpConfigPath, "utf-8")).mcpServers as Record<string, MCPServerConfig>;
  return _mcpServersCache;
}

// ── Module-level CopilotClient singleton ────────────────────────────────────
// The Copilot SDK spawns a CLI subprocess — we must share ONE client across
// all agent instances and requests to avoid spawning dozens of processes.

let _clientPromise: Promise<CopilotClient> | null = null;

async function getSharedClient(): Promise<CopilotClient> {
  if (!_clientPromise) {
    _clientPromise = (async () => {
      console.log("[CopilotSDKAgent] Starting shared Copilot CLI client…");
      const cliPath = join(
        process.cwd(),
        "node_modules",
        "@github",
        "copilot",
        "index.js"
      );
      console.log(`[CopilotSDKAgent] CLI path: ${cliPath}`);
      const client = new CopilotClient({ cliPath });
      await client.start();
      console.log("[CopilotSDKAgent] Copilot CLI client ready ✓");
      return client;
    })().catch((err) => {
      // Reset on failure so next call retries instead of returning stale rejected promise
      _clientPromise = null;
      throw err;
    });
  }
  return _clientPromise;
}

// Track already-processed messages per thread to prevent cross-user collisions
const MAX_PROCESSED_MESSAGES = 1000;
const _processedMessages = new Set<string>();

function trackProcessedMessage(threadId: string, msg: string): void {
  const key = `${threadId}:${msg}`;
  if (_processedMessages.size >= MAX_PROCESSED_MESSAGES) {
    // Evict oldest entries (Set iterates in insertion order)
    const iter = _processedMessages.values();
    for (let i = 0; i < MAX_PROCESSED_MESSAGES / 2; i++) {
      const val = iter.next().value;
      if (val !== undefined) _processedMessages.delete(val);
    }
  }
  _processedMessages.add(key);
}

// ── Azure OpenAI Token Provider (Managed Identity) ──────────────────────────
// Uses DefaultAzureCredential → works with System-Assigned Managed Identity on
// Azure App Service, and with Azure CLI / VS Code credentials locally.
// The token is auto-refreshed by the SDK — no manual cache needed.

const AZURE_OPENAI_SCOPE = "https://cognitiveservices.azure.com/.default";
let _azureTokenProvider: (() => Promise<string>) | null = null;

function getAzureOpenAITokenProvider(): () => Promise<string> {
  if (!_azureTokenProvider) {
    const credential = new DefaultAzureCredential();
    _azureTokenProvider = getBearerTokenProvider(credential, AZURE_OPENAI_SCOPE);
    console.log("[CopilotSDKAgent] Azure OpenAI token provider initialized (Managed Identity / DefaultAzureCredential)");
  }
  return _azureTokenProvider;
}

// ── CopilotSDKAgent — custom AG-UI agent ────────────────────────────────────

interface CopilotSDKAgentConfig {
  agentId?: string;
  /** Azure OpenAI endpoint (e.g. "https://fgiai.openai.azure.com/openai/v1/") */
  endpoint: string;
  /** Model / deployment name (e.g. "gpt-5.2") */
  model?: string;
}

export class CopilotSDKAgent extends AbstractAgent {
  private endpoint: string;
  private modelName: string;

  constructor(config: CopilotSDKAgentConfig) {
    super({
      agentId: config.agentId ?? "skynav_agent",
      description: "SkyNav 🎈 — Loire Valley balloon fleet manager powered by GitHub Copilot SDK",
      initialState: INITIAL_AGENT_STATE,
    });
    this.endpoint = config.endpoint;
    this.modelName = config.model ?? "gpt-5.2";
  }

  run(input: RunAgentInput): Observable<BaseEvent> {
    return new Observable<BaseEvent>((subscriber) => {
      const userMsg = this.extractUserMessage(input);
      const runId = input.runId ?? crypto.randomUUID();
      const threadId = input.threadId ?? crypto.randomUUID();
      const ts = Date.now();

      // Skip suggestion requests and duplicate/already-processed messages
      const shouldSkip =
        userMsg.startsWith("Suggest what the user could say next") ||
        _processedMessages.has(`${threadId}:${userMsg}`);

      if (shouldSkip) {
        console.log(`[CopilotSDKAgent] Skipping: "${userMsg.slice(0, 50)}…"`);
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

      // Mark as processed before running (scoped by threadId)
      trackProcessedMessage(threadId, userMsg);

      this.runCopilotSession(input, subscriber).catch((err) => {
        console.error("[CopilotSDKAgent] Fatal error:", err);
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

  private async runCopilotSession(
    input: RunAgentInput,
    subscriber: import("rxjs").Subscriber<BaseEvent>
  ) {
    const runId = input.runId ?? crypto.randomUUID();
    const threadId = input.threadId ?? crypto.randomUUID();

    // Helper to emit AG-UI events with all required fields
    const emit = (event: Record<string, unknown>) => {
      event.timestamp ??= Date.now();
      event.rawEvent ??= {};
      console.log(`[AG-UI] ${event.type}`);
      subscriber.next(event as BaseEvent);
    };

    // 1. Emit RUN_STARTED
    emit({ type: EventType.RUN_STARTED, runId, threadId });

    // 2. Get the shared CopilotClient (singleton)
    const client = await getSharedClient();

    // 3. Build session config with MCP servers + Azure OpenAI provider
    const mcpServers = loadMCPServers();
    const tokenProvider = getAzureOpenAITokenProvider();
    const bearerToken = await tokenProvider();

    const sessionConfig: {
      model: string;
      tools: never[];
      systemMessage: { mode: "replace"; content: string };
      onPermissionRequest: typeof approveAll;
      streaming: boolean;
      mcpServers: Record<string, { type: "stdio"; command: string; args: string[]; tools: string[]; env?: Record<string, string> }>;
      provider: { type: "azure"; baseUrl: string; bearerToken: string; azure: { apiVersion: string } };
    } = {
      model: this.modelName,
      tools: [], // NO custom tools — all 20 tools come from MCP servers
      systemMessage: { mode: "replace", content: SKYNAV_SYSTEM_PROMPT },
      onPermissionRequest: approveAll,
      streaming: true,
      mcpServers: Object.fromEntries(
        Object.entries(mcpServers).map(([name, config]) => [
          name,
          {
            type: "stdio" as const,
            command: config.command,
            args: config.args,
            tools: ["*"] as string[],
            env: config.env,
          },
        ])
      ),
      provider: {
        type: "azure",
        baseUrl: this.endpoint,
        bearerToken,
        azure: { apiVersion: "2024-10-21" },
      },
    };

    console.log(`[CopilotSDKAgent] Azure OpenAI: ${this.endpoint} / model: ${this.modelName}`);

    // 4. Create a session
    console.log("[CopilotSDKAgent] Creating session…");
    const session = await client.createSession(sessionConfig);
    console.log(`[CopilotSDKAgent] Session created: ${session.sessionId}`);

    // 5. Extract user message
    const userMessage = this.extractUserMessage(input);
    console.log(`[CopilotSDKAgent] User message: "${userMessage.slice(0, 80)}…"`);

    // 6. Wire up event handlers to translate Copilot SDK → AG-UI events
    const messageId = crypto.randomUUID();
    let textStarted = false;

    // Streaming text deltas
    session.on("assistant.message_delta", (event) => {
      const content = event.data.deltaContent;
      if (content) {
        if (!textStarted) {
          textStarted = true;
          emit({ type: EventType.TEXT_MESSAGE_START, messageId, role: "assistant" });
        }
        emit({ type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta: content });
      }
    });

    // Final complete message (fallback when streaming is off)
    session.on("assistant.message", (event) => {
      if (!textStarted && event.data.content) {
        textStarted = true;
        emit({ type: EventType.TEXT_MESSAGE_START, messageId, role: "assistant" });
        emit({ type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta: event.data.content });
      }
    });

    // Tool execution start → AG-UI TOOL_CALL_START + TOOL_CALL_ARGS
    const toolCallNames = new Map<string, string>();
    session.on("tool.execution_start", (event) => {
      const toolCallId = event.data.toolCallId;
      const toolName = event.data.toolName;
      toolCallNames.set(toolCallId, toolName);
      console.log(`[CopilotSDKAgent] Tool call: ${toolName} (${toolCallId})`);
      emit({
        type: EventType.TOOL_CALL_START,
        toolCallId,
        toolCallName: toolName,
        parentMessageId: messageId,
      });
      if (event.data.arguments) {
        emit({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId,
          delta:
            typeof event.data.arguments === "string"
              ? event.data.arguments
              : JSON.stringify(event.data.arguments),
        });
      }
    });

    // Tool execution complete → AG-UI TOOL_CALL_END + STATE_DELTA
    session.on("tool.execution_complete", (event) => {
      const toolCallId = event.data.toolCallId;
      emit({ type: EventType.TOOL_CALL_END, toolCallId });

      // Emit STATE_DELTA for tools that modify map/dashboard state
      const toolName = toolCallNames.get(toolCallId);
      const resultStr =
        typeof event.data.result === "string"
          ? event.data.result
          : event.data.result?.content ?? "";

      console.log(
        `[CopilotSDKAgent] Tool completed: ${toolName}, result type: ${typeof event.data.result}`
      );

      // Parse tool results that need to update frontend state
      if (toolName === "get_balloon_detail" && resultStr) {
        try {
          const parsed = JSON.parse(resultStr);
          if (parsed.balloon_id) {
            emit({
              type: EventType.STATE_DELTA,
              delta: [
                { op: "replace", path: "/selectedBalloonId", value: parsed.balloon_id },
                {
                  op: "replace",
                  path: "/mapCenter",
                  value: { lat: parsed.latitude, lng: parsed.longitude },
                },
                { op: "replace", path: "/mapZoom", value: 14 },
              ],
            });
          }
        } catch (e) {
          console.error(`[CopilotSDKAgent] Failed to parse get_balloon_detail result:`, e);
        }
      } else if (toolName === "get_fleet_status" && resultStr) {
        try {
          const parsed = JSON.parse(resultStr);
          if (Array.isArray(parsed)) {
            emit({
              type: EventType.STATE_DELTA,
              delta: [{ op: "replace", path: "/fleetData", value: parsed }],
            });
          }
        } catch (e) {
          console.error(`[CopilotSDKAgent] Failed to parse get_fleet_status result:`, e);
        }
      } else if (toolName === "get_active_alerts" && resultStr) {
        try {
          const parsed = JSON.parse(resultStr);
          if (Array.isArray(parsed)) {
            emit({
              type: EventType.STATE_DELTA,
              delta: [{ op: "replace", path: "/activeAlerts", value: parsed }],
            });
          }
        } catch (e) {
          console.error(`[CopilotSDKAgent] Failed to parse get_active_alerts result:`, e);
        }
      }
    });

    // Errors
    session.on("session.error", (event) => {
      console.error(`[CopilotSDKAgent] Session error: ${event.data.message}`);
      emit({ type: EventType.RUN_ERROR, message: event.data.message, code: "SDK_ERROR" });
    });

    // 7. Send message and wait for idle (timeout 2 min)
    try {
      await session.sendAndWait({ prompt: userMessage }, 120_000);
    } catch (err) {
      console.error("[CopilotSDKAgent] sendAndWait error:", err);
      emit({
        type: EventType.RUN_ERROR,
        message: err instanceof Error ? err.message : String(err),
        code: "SEND_ERROR",
      });
    }

    // 8. Close text message if opened
    if (textStarted) {
      emit({ type: EventType.TEXT_MESSAGE_END, messageId });
    }

    // 9. Emit RUN_FINISHED
    emit({ type: EventType.RUN_FINISHED, runId, threadId });

    // 10. Cleanup session
    await session.destroy();
    console.log("[CopilotSDKAgent] Session destroyed ✓");

    subscriber.complete();
  }

  private extractUserMessage(input: RunAgentInput): string {
    const messages = input.messages ?? [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg && msg.role === "user") {
        return (msg as { content?: string }).content ?? "";
      }
    }
    return "Hello";
  }

  clone(): CopilotSDKAgent {
    return new CopilotSDKAgent({
      agentId: this.agentId,
      endpoint: this.endpoint,
      model: this.modelName,
    });
  }
}
