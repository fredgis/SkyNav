import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import express, { Express } from "express";
import { copilotKitRouter } from "../copilotkit";
import { Observable } from "rxjs";
import { EventType } from "@ag-ui/client";

// Mock the CopilotSDKAgent
vi.mock("../../../../Frontend/src/lib/copilot-sdk-agent", () => ({
  CopilotSDKAgent: vi.fn().mockImplementation(() => ({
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
    run: vi.fn().mockImplementation(() => {
      return new Observable((subscriber) => {
        subscriber.next({
          type: EventType.RUN_STARTED,
          runId: "run-123",
          threadId: "thread-123",
          timestamp: Date.now(),
          rawEvent: {},
        });
        subscriber.next({
          type: EventType.TEXT_MESSAGE_START,
          messageId: "msg-123",
          role: "assistant",
          timestamp: Date.now(),
          rawEvent: {},
        });
        subscriber.next({
          type: EventType.TEXT_MESSAGE_CONTENT,
          messageId: "msg-123",
          delta: "Hello from SkyNav!",
          timestamp: Date.now(),
          rawEvent: {},
        });
        subscriber.next({
          type: EventType.TEXT_MESSAGE_END,
          messageId: "msg-123",
          timestamp: Date.now(),
          rawEvent: {},
        });
        subscriber.next({
          type: EventType.RUN_FINISHED,
          runId: "run-123",
          threadId: "thread-123",
          timestamp: Date.now(),
          rawEvent: {},
        });
        subscriber.complete();
      });
    }),
  })),
}));

describe("CopilotKit SSE Endpoint", () => {
  let app: Express;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use("/api/copilotkit", copilotKitRouter);
  });

  it("should return 400 if message is missing", async () => {
    const response = await request(app).post("/api/copilotkit").send({});

    expect(response.status).toBe(400);
    expect(response.body.error).toContain("Missing or invalid");
  });

  it("should stream SSE events for a valid message", async () => {
    const response = await request(app).post("/api/copilotkit").send({
      message: "Where are our balloons?",
      threadId: "thread-123",
    });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("text/event-stream");
    expect(response.text).toContain("RUN_STARTED");
    expect(response.text).toContain("TEXT_MESSAGE_START");
    expect(response.text).toContain("TEXT_MESSAGE_CONTENT");
    expect(response.text).toContain("RUN_FINISHED");
  });

  it("should handle errors gracefully", async () => {
    // Mock an error
    const { CopilotSDKAgent } = await import("../../../../Frontend/src/lib/copilot-sdk-agent");
    vi.mocked(CopilotSDKAgent).mockImplementationOnce(() => {
      return {
        initialState: {},
        run: vi.fn().mockImplementation(() => {
          return new Observable((subscriber) => {
            subscriber.error(new Error("Test error"));
          });
        }),
      } as any;
    });

    const response = await request(app).post("/api/copilotkit").send({
      message: "Cause an error",
      threadId: "thread-123",
    });

    expect(response.status).toBe(200);
    expect(response.text).toContain("RUN_ERROR");
  });

  it("should generate threadId and runId if not provided", async () => {
    const response = await request(app).post("/api/copilotkit").send({
      message: "Hello",
    });

    expect(response.status).toBe(200);
    expect(response.text).toContain("RUN_STARTED");
  });
});
