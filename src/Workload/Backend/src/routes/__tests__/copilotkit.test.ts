import { describe, it, expect, vi, beforeAll } from "vitest";

// ─── Mocks (hoisted by vitest before any imports) ───────────────────────────

// Mock fs so module-level readFileSync calls succeed without real files
vi.mock("node:fs", () => ({
  readFileSync: vi
    .fn()
    .mockReturnValue("# SkyNav Agent — mock system prompt"),
}));

// Mock Azure Identity
vi.mock("@azure/identity", () => ({
  DefaultAzureCredential: vi.fn(),
  getBearerTokenProvider: vi
    .fn()
    .mockReturnValue(() => Promise.resolve("mock-token")),
}));

// Mock OpenAI
vi.mock("openai", () => ({
  AzureOpenAI: vi.fn(),
}));

// Capture constructor args for assertions
const capturedRuntimeArgs: unknown[] = [];
const capturedAdapterArgs: unknown[] = [];
const capturedEndpointArgs: unknown[] = [];

const mockInnerHandler = vi.fn();

vi.mock("@copilotkit/runtime", () => ({
  CopilotRuntime: vi.fn().mockImplementation((...args: unknown[]) => {
    capturedRuntimeArgs.push(...args);
    return { __mock: "runtime" };
  }),
  OpenAIAdapter: vi.fn().mockImplementation((...args: unknown[]) => {
    capturedAdapterArgs.push(...args);
    return { __mock: "adapter" };
  }),
  copilotRuntimeNodeHttpEndpoint: vi
    .fn()
    .mockImplementation((...args: unknown[]) => {
      capturedEndpointArgs.push(...args);
      return mockInnerHandler;
    }),
}));

// ─── Tests ──────────────────────────────────────────────────────────────────

describe("CopilotKit Runtime Endpoint", () => {
  let copilotKitRouter: unknown;
  let systemPrompt: unknown;

  beforeAll(async () => {
    const mod = await import("../copilotkit.js");
    copilotKitRouter = mod.copilotKitRouter;
    systemPrompt = mod.systemPrompt;
  });

  it("exports copilotKitRouter as a function (Express middleware)", () => {
    expect(copilotKitRouter).toBeDefined();
    expect(typeof copilotKitRouter).toBe("function");
  });

  it("exports systemPrompt loaded from AGENTS.md", () => {
    expect(typeof systemPrompt).toBe("string");
    expect(systemPrompt).toContain("SkyNav");
  });

  it("creates CopilotRuntime (no args — MCP tools provided by frontend)", async () => {
    const { CopilotRuntime } = await import("@copilotkit/runtime");
    expect(CopilotRuntime).toHaveBeenCalledTimes(1);
  });

  it("creates OpenAIAdapter with an AzureOpenAI client and model", async () => {
    const { OpenAIAdapter } = await import("@copilotkit/runtime");
    expect(OpenAIAdapter).toHaveBeenCalledTimes(1);
    const adapterArg = capturedAdapterArgs[0] as Record<string, unknown>;
    expect(adapterArg).toHaveProperty("openai");
    expect(adapterArg).toHaveProperty("model");
  });

  it("calls copilotRuntimeNodeHttpEndpoint with runtime and serviceAdapter", async () => {
    const { copilotRuntimeNodeHttpEndpoint } = await import(
      "@copilotkit/runtime"
    );
    expect(copilotRuntimeNodeHttpEndpoint).toHaveBeenCalledTimes(1);

    const endpointArg = capturedEndpointArgs[0] as Record<string, unknown>;
    expect(endpointArg).toHaveProperty("endpoint", "/api/copilotkit");
    expect(endpointArg).toHaveProperty("runtime");
    expect(endpointArg).toHaveProperty("serviceAdapter");
  });

  it("copilotKitRouter delegates to the inner handler", () => {
    const fakeReq = {} as import("node:http").IncomingMessage;
    const fakeRes = {} as import("node:http").ServerResponse;
    const fakeNext = vi.fn();

    (copilotKitRouter as Function)(fakeReq, fakeRes, fakeNext);
    expect(mockInnerHandler).toHaveBeenCalledWith(fakeReq, fakeRes);
  });
});
