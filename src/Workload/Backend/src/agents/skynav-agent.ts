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
import { geocodeLocation } from "../lib/geocode.js";
import {
  getCurrentWeatherFromMcp,
  getWindAtAltitudeFromMcp,
  getWindForecastFromMcp,
} from "../lib/wind-mcp-client.js";

// ── OpenAI Tool Definitions ─────────────────────────────────────────────────

const TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "get_fleet_status",
      description:
        "Get the current position and status of all balloons in the fleet (latest telemetry per balloon, including battery level).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_balloon_detail",
      description:
        "Get the last 100 telemetry records for a specific balloon (includes altitude, speed, propane, battery, wind, position history).",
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
  {
    type: "function",
    function: {
      name: "get_active_alerts",
      description:
        "Get active flight alerts for the fleet (last 1 hour). Can filter by balloon_id or severity.",
      parameters: {
        type: "object",
        properties: {
          balloon_id: {
            type: "string",
            description: "Optional balloon ID to filter alerts for a specific balloon",
          },
          severity: {
            type: "string",
            enum: ["info", "warning", "critical"],
            description: "Optional severity filter",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_weather",
      description:
        "Get the latest weather observations near the fleet area (Loire Valley). Includes temperature, humidity, pressure, wind.",
      parameters: {
        type: "object",
        properties: {
          latitude: {
            type: "number",
            description: "Optional latitude to get weather near a specific point (defaults to Loire Valley center)",
          },
          longitude: {
            type: "number",
            description: "Optional longitude to get weather near a specific point",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "geocode_location",
      description:
        "Convert a city, town, landmark, or place name in France into latitude/longitude coordinates for map focus.",
      parameters: {
        type: "object",
        properties: {
          location: {
            type: "string",
            description: "Place name to geocode, for example Tours, Amboise, or Orleans",
          },
        },
        required: ["location"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_external_weather",
      description:
        "Get current weather from Open-Meteo via MCP for a precise latitude/longitude, including temperature, humidity, pressure, wind speed, and wind direction.",
      parameters: {
        type: "object",
        properties: {
          latitude: {
            type: "number",
            description: "Latitude in decimal degrees",
          },
          longitude: {
            type: "number",
            description: "Longitude in decimal degrees",
          },
        },
        required: ["latitude", "longitude"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_wind_at_altitude",
      description:
        "Get an external wind profile from MCP/Open-Meteo at 200m, 500m, 800m, and 1200m for a specific latitude/longitude.",
      parameters: {
        type: "object",
        properties: {
          latitude: {
            type: "number",
            description: "Latitude in decimal degrees",
          },
          longitude: {
            type: "number",
            description: "Longitude in decimal degrees",
          },
        },
        required: ["latitude", "longitude"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_wind_forecast",
      description:
        "Get a 24-hour external wind forecast from MCP/Open-Meteo for a latitude/longitude and optional altitude.",
      parameters: {
        type: "object",
        properties: {
          latitude: {
            type: "number",
            description: "Latitude in decimal degrees",
          },
          longitude: {
            type: "number",
            description: "Longitude in decimal degrees",
          },
          altitude_m: {
            type: "number",
            description: "Optional altitude in meters (default: 500m)",
          },
        },
        required: ["latitude", "longitude"],
      },
    },
  },
];

// ── Tool Execution ──────────────────────────────────────────────────────────

async function executeTool(
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const parseCoordinate = (value: unknown): number | null => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : null;
  };

  try {
    switch (name) {
      case "get_fleet_status": {
        const balloons = await executeKql(`
          balloon_telemetry
          | summarize arg_max(timestamp, *) by balloon_id
          | project balloon_id, timestamp, latitude, longitude, altitude_m,
                    heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg,
                    temperature_c, propane_level_pct, passenger_count,
                    flight_phase, pilot_name, battery_pct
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
                    flight_phase, pilot_name, battery_pct
        `);
        return JSON.stringify({ records, count: records.length });
      }

      case "get_active_alerts": {
        const filters: string[] = [];
        if (args.balloon_id) {
          const bid = String(args.balloon_id);
          if (!/^[A-Za-z0-9_-]+$/.test(bid)) {
            return JSON.stringify({ error: "Invalid balloon_id format" });
          }
          filters.push(`| where balloon_id == "${bid}"`);
        }
        if (args.severity) {
          const sev = String(args.severity);
          if (!["info", "warning", "critical"].includes(sev)) {
            return JSON.stringify({ error: "Invalid severity" });
          }
          filters.push(`| where severity == "${sev}"`);
        }
        const alerts = await executeKql(`
          flight_alerts
          | where timestamp > ago(1h)
          ${filters.join("\n          ")}
          | order by timestamp desc
          | take 50
          | project alert_id, balloon_id, timestamp, alert_type, severity,
                    message, triggering_metric_value
        `);
        return JSON.stringify({ alerts, count: alerts.length });
      }

      case "get_weather": {
        const lat = Number(args.latitude) || 47.25;
        const lon = Number(args.longitude) || 0.98;
        const radius = 0.25; // ~25km
        const observations = await executeKql(`
          weather_observations
          | where timestamp > ago(30m)
          | where latitude between (${(lat - radius).toFixed(4)} .. ${(lat + radius).toFixed(4)})
            and longitude between (${(lon - radius).toFixed(4)} .. ${(lon + radius).toFixed(4)})
          | summarize arg_max(timestamp, *) by observation_id
          | order by timestamp desc
          | take 20
          | project observation_id, timestamp, latitude, longitude,
                    ambient_temperature_c, humidity_pct, atmospheric_pressure_mb,
                    wind_speed_kmh, wind_direction_deg
        `);
        return JSON.stringify({ observations, count: observations.length });
      }

      case "geocode_location": {
        const location = String(args.location ?? "").trim();
        if (!location) {
          return JSON.stringify({ error: "Missing location" });
        }

        const geocoded = await geocodeLocation(location);
        if (!geocoded) {
          return JSON.stringify({ error: `Location not found: ${location}` });
        }

        return JSON.stringify(geocoded);
      }

      case "get_external_weather": {
        const latitude = parseCoordinate(args.latitude);
        const longitude = parseCoordinate(args.longitude);
        if (latitude === null || longitude === null) {
          return JSON.stringify({ error: "Missing or invalid latitude/longitude" });
        }

        const weather = await getCurrentWeatherFromMcp({ latitude, longitude });
        return JSON.stringify(weather);
      }

      case "get_wind_at_altitude": {
        const latitude = parseCoordinate(args.latitude);
        const longitude = parseCoordinate(args.longitude);
        if (latitude === null || longitude === null) {
          return JSON.stringify({ error: "Missing or invalid latitude/longitude" });
        }

        const profile = await getWindAtAltitudeFromMcp({ latitude, longitude });
        return JSON.stringify(profile);
      }

      case "get_wind_forecast": {
        const latitude = parseCoordinate(args.latitude);
        const longitude = parseCoordinate(args.longitude);
        const altitude = args.altitude_m === undefined ? undefined : parseCoordinate(args.altitude_m);
        if (latitude === null || longitude === null) {
          return JSON.stringify({ error: "Missing or invalid latitude/longitude" });
        }
        if (args.altitude_m !== undefined && altitude === null) {
          return JSON.stringify({ error: "Invalid altitude_m" });
        }

        const forecast = await getWindForecastFromMcp({
          latitude,
          longitude,
          altitude_m: altitude ?? undefined,
        });
        return JSON.stringify(forecast);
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

export interface SkyNavChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Short-lived dedup cache — entries expire after 30 seconds. */
const _recentMessages = new Map<string, number>();
const DEDUP_TTL_MS = 30_000;

function isDuplicate(msg: string): boolean {
  const now = Date.now();
  // Prune expired entries
  for (const [k, ts] of _recentMessages) {
    if (now - ts > DEDUP_TTL_MS) _recentMessages.delete(k);
  }
  if (_recentMessages.has(msg)) return true;
  _recentMessages.set(msg, now);
  return false;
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

      // Skip suggestion/duplicate requests (dedup expires after 30s)
      const shouldSkip =
        userMsg.startsWith("Suggest what the user could say next") ||
        isDuplicate(userMsg);

      if (shouldSkip) {
        console.log(`[SkyNavAgent] Skipping: "${userMsg.slice(0, 50)}…"`);
        subscriber.next({ type: EventType.RUN_STARTED, runId, threadId, timestamp: ts, rawEvent: {} } as BaseEvent);
        subscriber.next({ type: EventType.RUN_FINISHED, runId, threadId, timestamp: ts, rawEvent: {} } as BaseEvent);
        subscriber.complete();
        return;
      }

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

  async respond(history: SkyNavChatMessage[]): Promise<string> {
    return this.completeChat(history);
  }

  // ── Core: multi-turn chat with tool calling ──────────────────────────────

  private async completeChat(history: SkyNavChatMessage[]): Promise<string> {
    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: this.systemPrompt },
      ...history.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    ];

    const MAX_TOOL_ROUNDS = 5;
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await this.openai.chat.completions.create({
        model: this.modelName,
        messages,
        tools: TOOLS,
        stream: false,
      });

      const choice = response.choices[0];
      if (!choice) break;

      const assistantMsg = choice.message;
      const toolCalls = assistantMsg.tool_calls;

      if (toolCalls && toolCalls.length > 0) {
        messages.push(assistantMsg);

        for (const tc of toolCalls) {
          const toolName = tc.function.name;
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(tc.function.arguments || "{}");
          } catch {
            args = {};
          }

          const result = await executeTool(toolName, args);
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: result,
          });
        }
        continue;
      }

      if (typeof assistantMsg.content === "string" && assistantMsg.content.trim()) {
        return assistantMsg.content;
      }

      if (Array.isArray(assistantMsg.content)) {
        const text = assistantMsg.content
          .map((part) => (part.type === "text" ? part.text : ""))
          .join("\n")
          .trim();
        if (text) return text;
      }

      break;
    }

    return "I couldn't produce a response for that request.";
  }

  private async streamChat(
    input: RunAgentInput,
    subscriber: import("rxjs").Subscriber<BaseEvent>,
  ) {
    const runId = input.runId ?? crypto.randomUUID();
    const threadId = input.threadId ?? crypto.randomUUID();

    const emit = (partial: Record<string, unknown>) =>
      subscriber.next({ timestamp: Date.now(), rawEvent: {}, ...partial } as BaseEvent);

    emit({ type: EventType.RUN_STARTED, runId, threadId });

    const history = (input.messages ?? [])
      .filter((message) => message.role === "user" || message.role === "assistant")
      .map((message) => ({
        role: message.role as "user" | "assistant",
        content: ((message as Record<string, unknown>).content as string | undefined) ?? "",
      }));

    const assistantText = await this.completeChat(history);
    const messageId = crypto.randomUUID();
    emit({ type: EventType.TEXT_MESSAGE_START, messageId, role: "assistant" });
    emit({ type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta: assistantText });
    emit({ type: EventType.TEXT_MESSAGE_END, messageId });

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
