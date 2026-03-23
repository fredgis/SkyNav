import { describe, it, expect, vi, beforeEach } from "vitest";
import { CopilotSDKAgent } from "../../../../Backend/src/agents/copilot-sdk-agent";
import { EventType } from "@ag-ui/client";

// Mock @github/copilot-sdk
vi.mock("@github/copilot-sdk", () => ({
  CopilotClient: vi.fn().mockImplementation(() => ({
    start: vi.fn().mockResolvedValue(undefined),
    createSession: vi.fn().mockResolvedValue({
      sessionId: "test-session",
      on: vi.fn(),
      sendAndWait: vi.fn().mockResolvedValue(undefined),
      destroy: vi.fn().mockResolvedValue(undefined),
    }),
  })),
  approveAll: vi.fn(),
}));

// Mock fs and path
vi.mock("fs", () => ({
  readFileSync: vi.fn().mockReturnValue("Mock SkyNav system prompt"),
}));

vi.mock("path", () => ({
  join: vi.fn((...args: string[]) => args.join("/")),
}));

describe("CopilotSDKAgent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should emit RUN_STARTED and RUN_FINISHED for a simple message", (done) => {
    const agent = new CopilotSDKAgent({ agentId: "test_agent" });
    const events: unknown[] = [];

    const input = {
      messages: [{ role: "user" as const, content: "Hello" }],
      threadId: "thread-123",
      runId: "run-123",
    };

    const observable = agent.run(input);

    observable.subscribe({
      next: (event) => {
        events.push(event);
      },
      complete: () => {
        const eventTypes = events.map((e: any) => e.type);
        expect(eventTypes).toContain(EventType.RUN_STARTED);
        expect(eventTypes).toContain(EventType.RUN_FINISHED);
        done();
      },
      error: done,
    });
  });

  it("should skip suggestion requests", (done) => {
    const agent = new CopilotSDKAgent();
    const events: unknown[] = [];

    const input = {
      messages: [
        { role: "user" as const, content: "Suggest what the user could say next based on..." },
      ],
      threadId: "thread-123",
      runId: "run-123",
    };

    const observable = agent.run(input);

    observable.subscribe({
      next: (event) => {
        events.push(event);
      },
      complete: () => {
        expect(events.length).toBe(2); // Only RUN_STARTED and RUN_FINISHED
        done();
      },
      error: done,
    });
  });

  it("should extract user message from messages array", () => {
    const agent = new CopilotSDKAgent();
    const input = {
      messages: [
        { role: "system" as const, content: "System message" },
        { role: "user" as const, content: "User question" },
        { role: "assistant" as const, content: "Assistant response" },
      ],
    };

    const extracted = (agent as any).extractUserMessage(input);
    expect(extracted).toBe("User question");
  });

  it("should return 'Hello' when no user message found", () => {
    const agent = new CopilotSDKAgent();
    const input = {
      messages: [{ role: "system" as const, content: "System message" }],
    };

    const extracted = (agent as any).extractUserMessage(input);
    expect(extracted).toBe("Hello");
  });

  it("should clone with same configuration", () => {
    const agent = new CopilotSDKAgent({
      agentId: "test_agent",
      model: "gpt-4o",
      provider: {
        type: "azure",
        baseUrl: "https://example.com",
        apiKey: "test-key",
      },
    });

    const cloned = agent.clone();
    expect(cloned.agentId).toBe("test_agent");
  });
});
