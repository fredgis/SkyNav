import type { Response } from "express";

interface ConnectedSession {
  res: Response;
  threadId: string;
}

const sessions = new Map<string, ConnectedSession>();

export function registerSession(sessionId: string, res: Response, threadId: string): void {
  sessions.set(sessionId, { res, threadId });
}

export function unregisterSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function broadcastAlert(alert: Record<string, unknown>): number {
  let sent = 0;
  for (const [id, session] of sessions) {
    try {
      session.res.write(`data: ${JSON.stringify({ type: "ALERT", alert })}\n\n`);
      sent++;
    } catch {
      sessions.delete(id);
    }
  }
  return sent;
}

export function getSessionCount(): number {
  return sessions.size;
}
