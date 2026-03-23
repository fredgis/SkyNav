/**
 * CopilotKit Runtime endpoint — replaces the old CopilotSDKAgent / AG-UI bridge.
 *
 * Uses CopilotRuntime with OpenAIAdapter backed by Azure OpenAI (Managed
 * Identity / keyless auth via DefaultAzureCredential).
 *
 * MCP tool integration:
 *   Our MCP servers use stdio transport. CopilotKit's built-in `mcpServers`
 *   config only supports SSE endpoints, so tools are surfaced to the LLM via
 *   the frontend CopilotKit hooks (useCopilotAction) or will be bridged via
 *   a custom createMCPClient implementation in a follow-up iteration.
 *   The system prompt loaded from AGENTS.md describes all available tools so
 *   the model knows what's possible; the frontend sends it as `instructions`.
 */

import {
  CopilotRuntime,
  OpenAIAdapter,
  copilotRuntimeNodeHttpEndpoint,
} from "@copilotkit/runtime";
import { AzureOpenAI } from "openai";
import {
  DefaultAzureCredential,
  getBearerTokenProvider,
} from "@azure/identity";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import { SkyNavAgent } from "../agents/skynav-agent.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ── Azure OpenAI with Managed Identity (keyless) ────────────────────────────

const credential = new DefaultAzureCredential();
const azureADTokenProvider = getBearerTokenProvider(
  credential,
  "https://cognitiveservices.azure.com/.default",
);

const rawEndpoint =
  process.env["SKYNAV_AZURE_OPENAI_ENDPOINT"] ??
  "https://fgiai.openai.azure.com";
const model =
  process.env["SKYNAV_AZURE_OPENAI_MODEL"] ?? "gpt-5.2";

// AzureOpenAI expects the resource endpoint and appends /openai internally.
// Normalize any env var that may already include /openai or /openai/v1.
const endpointOrigin = new URL(rawEndpoint).origin;

const openai = new AzureOpenAI({
  azureADTokenProvider,
  deployment: model,
  apiVersion: "2024-10-21",
  endpoint: endpointOrigin,
});

const serviceAdapter = new OpenAIAdapter({ openai, model });

// ── System Prompt ───────────────────────────────────────────────────────────
// Loaded for reference / future injection. In CopilotKit the frontend
// typically provides instructions via <CopilotKit instructions={...}>.

export const systemPrompt = (() => {
  // In production dist/routes/ is 2 levels below package root (wwwroot/).
  // In dev (ts-node) src/routes/ is also 2 levels below Backend/, and
  // AGENTS.md sits one more level up in src/.
  const candidates = [
    join(__dirname, "..", "..", "AGENTS.md"),        // prod: wwwroot/AGENTS.md
    join(__dirname, "..", "..", "..", "AGENTS.md"),   // dev: Backend/../AGENTS.md
    join(__dirname, "..", "..", "..", "..", "AGENTS.md"), // dev: src/AGENTS.md
  ];
  for (const p of candidates) {
    try { return readFileSync(p, "utf-8"); } catch { /* try next */ }
  }
  console.warn("AGENTS.md not found – using fallback system prompt");
  return "You are SkyNav Agent, an AI assistant for hot air balloon fleet management.";
})();

// ── CopilotRuntime ──────────────────────────────────────────────────────────

const skynavAgent = new SkyNavAgent({ openai, model, systemPrompt });

const runtime = new CopilotRuntime({
  agents: {
    skynav_agent: skynavAgent,
    default: skynavAgent,
  },
});

// ── Express-compatible endpoint handler ─────────────────────────────────────

const handler = copilotRuntimeNodeHttpEndpoint({
  endpoint: "/",
  runtime,
  serviceAdapter,
});

/**
 * Express middleware wrapper around the CopilotKit handler.
 * `copilotRuntimeNodeHttpEndpoint` returns `(req, res?) => ...` which is
 * compatible at runtime but needs a thin adapter for Express's 3-arg
 * middleware signature.
 */
export function copilotKitRouter(
  req: IncomingMessage,
  res: ServerResponse,
  _next: () => void,
): void {
  void handler(req, res);
}

export { skynavAgent };
