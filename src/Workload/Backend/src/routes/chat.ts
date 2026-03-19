import { Router } from "express";
import { z } from "zod";
import { skynavAgent } from "./copilotkit.js";
import { executeKql } from "../lib/kql-client.js";
import { geocodeLocation } from "../lib/geocode.js";

const chatRouter = Router();

const ChatRequestSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().trim().min(1),
    }),
  ).min(1),
});

function extractBalloonId(input: string): string | null {
  const explicitMatch = input.match(/\bB[-\s]?(\d{1,3})\b/i);
  if (explicitMatch?.[1]) {
    return `B-${explicitMatch[1].padStart(3, "0")}`;
  }

  const numericMatch = input.match(/\b(?:balloon|ballon)\s*(\d{1,3})\b/i);
  if (numericMatch?.[1]) {
    return `B-${numericMatch[1].padStart(3, "0")}`;
  }

  return null;
}

function extractLocationFocusQuery(input: string): string | null {
  const trimmed = input.trim().replace(/[!?.,;:]+$/g, "");
  if (!trimmed) {
    return null;
  }

  const patterns = [
    /\b(?:center|centre|centrer|recenter|recentre|focus|zoom|show|move|go|pan)\b(?:[^\n]{0,30})?\b(?:on|sur|to|vers)\s+(.+)$/i,
    /\b(?:carte|map)\b(?:[^\n]{0,20})?\b(?:sur|on|to|vers)\s+(.+)$/i,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    const candidate = match?.[1]
      ?.replace(/^the\s+/i, "")
      ?.replace(/^(?:la|le|les|l')\s*/i, "")
      ?.replace(/\b(?:please|svp)$/i, "")
      ?.trim();

    if (candidate && !extractBalloonId(candidate)) {
      return candidate;
    }
  }

  return null;
}

function isMapFocusRequest(input: string): boolean {
  return /\b(center|centre|centrer|recenter|recentre|focus|zoom|show|move|go|pan|carte|map)\b/i.test(input);
}

function hasMapFocusPayload(reply: string): boolean {
  return /selectedBalloonId|mapCenter|mapZoom/.test(reply);
}

function soundsLikeMapCapabilityDisclaimer(reply: string): boolean {
  return /(?:cannot|can't|can not|unable to|impossible to).{0,40}(?:interact|control|move|center|centre|recenter|map|carte)/i.test(reply);
}

async function buildMapFocusReply(messages: Array<{ role: "user" | "assistant"; content: string }>): Promise<string | null> {
  const latestUserMessage = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
  const balloonId = extractBalloonId(latestUserMessage);

  if (balloonId) {
    const records = await executeKql(`
      balloon_telemetry
      | where balloon_id == "${balloonId}"
      | order by timestamp desc
      | take 1
      | project balloon_id, latitude, longitude
    `);

    const balloon = records[0];
    const latitude = Number(balloon?.["latitude"]);
    const longitude = Number(balloon?.["longitude"]);

    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      return [
        `Centered the map on **${balloonId}**.`,
        "",
        "```json",
        JSON.stringify(
          {
            selectedBalloonId: balloonId,
            mapCenter: { lat: latitude, lng: longitude },
            mapZoom: 13,
          },
          null,
          2,
        ),
        "```",
      ].join("\n");
    }
  }

  const location = extractLocationFocusQuery(latestUserMessage);
  if (!location) {
    return null;
  }

  const geocoded = await geocodeLocation(location);
  if (!geocoded) {
    return `I couldn't resolve **${location}** to a map location.`;
  }

  return [
    `Centered the map on **${geocoded.displayName}**.`,
    "",
    "```json",
    JSON.stringify(
      {
        selectedBalloonId: null,
        mapCenter: { lat: geocoded.lat, lng: geocoded.lng },
        mapZoom: 11,
      },
      null,
      2,
    ),
    "```",
  ].join("\n");
}

async function buildFallbackReply(messages: Array<{ role: "user" | "assistant"; content: string }>): Promise<string> {
  const latestUserMessage = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
  const mapFocusReply = await buildMapFocusReply(messages);
  if (mapFocusReply) {
    return mapFocusReply;
  }

  const balloonId = extractBalloonId(latestUserMessage);

  if (balloonId) {
    const records = await executeKql(`
      balloon_telemetry
      | where balloon_id == "${balloonId}"
      | order by timestamp desc
      | take 1
      | project balloon_id, timestamp, latitude, longitude, altitude_m, speed_kmh, flight_phase, pilot_name
    `);

    const balloon = records[0];
    if (balloon) {
      const latitude = Number(balloon["latitude"]);
      const longitude = Number(balloon["longitude"]);
      const altitude = Number(balloon["altitude_m"]);
      const speed = Number(balloon["speed_kmh"]);
      const phase = String(balloon["flight_phase"] ?? "unknown");
      const pilot = String(balloon["pilot_name"] ?? "Unknown");
      const timestamp = String(balloon["timestamp"] ?? "");

      return [
        `**${balloonId}** is currently near **${latitude.toFixed(5)}, ${longitude.toFixed(5)}**.`,
        "",
        `- Pilot: **${pilot}**`,
        `- Phase: **${phase}**`,
        `- Altitude: **${Number.isFinite(altitude) ? altitude.toFixed(0) : "unknown"} m**`,
        `- Speed: **${Number.isFinite(speed) ? speed.toFixed(1) : "unknown"} km/h**`,
        `- Timestamp: **${timestamp || "unknown"}**`,
        "",
        "```json",
        JSON.stringify(
          {
            selectedBalloonId: balloonId,
            mapCenter: Number.isFinite(latitude) && Number.isFinite(longitude) ? { lat: latitude, lng: longitude } : null,
            mapZoom: 13,
          },
          null,
          2,
        ),
        "```",
      ].join("\n");
    }

    return `I couldn't find recent telemetry for **${balloonId}**.`;
  }

  const fleet = await executeKql(`
    balloon_telemetry
    | summarize arg_max(timestamp, *) by balloon_id
    | project balloon_id, flight_phase, latitude, longitude, altitude_m
    | order by balloon_id asc
  `);

  if (fleet.length > 0) {
    const rows = fleet
      .slice(0, 6)
      .map((balloon) => {
        const balloonId = String(balloon["balloon_id"] ?? "unknown");
        const phase = String(balloon["flight_phase"] ?? "unknown");
        const altitude = Number(balloon["altitude_m"]);
        return `- **${balloonId}**: ${phase}, ${Number.isFinite(altitude) ? altitude.toFixed(0) : "unknown"} m`;
      });

    return [
      "I hit a temporary issue in the full assistant pipeline, but the fleet data is still available.",
      "",
      `Fleet size: **${fleet.length} balloons**`,
      ...rows,
      "",
      "Try asking for a specific balloon like **Where is balloon 1?** or **Show B-001**.",
    ].join("\n");
  }

  return "I hit a temporary issue in the full assistant pipeline and there is no fleet data available right now.";
}

chatRouter.post("/", async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid chat payload" });
    return;
  }

  try {
    const reply = await skynavAgent.respond(parsed.data.messages);
    const latestUserMessage = [...parsed.data.messages].reverse().find((message) => message.role === "user")?.content ?? "";

    if (isMapFocusRequest(latestUserMessage) && (soundsLikeMapCapabilityDisclaimer(reply) || !hasMapFocusPayload(reply))) {
      try {
        const repairedReply = await buildMapFocusReply(parsed.data.messages);
        if (repairedReply) {
          res.json({ reply: repairedReply, repaired: true });
          return;
        }
      } catch (repairError) {
        console.warn("[chatRouter] Failed to repair map focus reply:", repairError);
      }
    }

    res.json({ reply });
  } catch (error) {
    console.error("[chatRouter] Failed to generate reply:", error);

    try {
      const reply = await buildFallbackReply(parsed.data.messages);
      res.json({ reply, degraded: true });
    } catch (fallbackError) {
      console.error("[chatRouter] Fallback reply failed:", fallbackError);
      res.status(500).json({
        error: "The assistant could not process the message.",
        message: fallbackError instanceof Error ? fallbackError.message : "Unknown error",
      });
    }
  }
});

export { chatRouter };