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

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ── Azure OpenAI with Managed Identity (keyless) ────────────────────────────

const credential = new DefaultAzureCredential();
const azureADTokenProvider = getBearerTokenProvider(
  credential,
  "https://cognitiveservices.azure.com/.default",
);

const endpoint =
  process.env["SKYNAV_AZURE_OPENAI_ENDPOINT"] ??
  "https://fgiai.openai.azure.com/openai/v1/";
const model =
  process.env["SKYNAV_AZURE_OPENAI_MODEL"] ?? "gpt-5.2";

// Extract resource name from endpoint URL (e.g. "fgiai")
const resource = new URL(endpoint).hostname.split(".")[0] ?? "unknown";

const openai = new AzureOpenAI({
  azureADTokenProvider,
  deployment: model,
  apiVersion: "2024-10-21",
  endpoint: `https://${resource}.openai.azure.com`,
});

const serviceAdapter = new OpenAIAdapter({ openai, model });

// ── System Prompt ───────────────────────────────────────────────────────────
// Loaded for reference / future injection. In CopilotKit the frontend
// typically provides instructions via <CopilotKit instructions={...}>.

export const systemPrompt = readFileSync(
  join(__dirname, "..", "..", "..", "..", "AGENTS.md"),
  "utf-8",
);

// ── CopilotRuntime ──────────────────────────────────────────────────────────

const runtime = new CopilotRuntime();

// ── Express-compatible endpoint handler ─────────────────────────────────────

const handler = copilotRuntimeNodeHttpEndpoint({
  endpoint: "/api/copilotkit",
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
