import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { WorkloadProvider, useWorkloadContext } from "./WorkloadContext.js";

// Test component that consumes the context
function TestComponent(): JSX.Element {
  const { workspaceId, itemId, isEmbedded } = useWorkloadContext();
  return (
    <div>
      <div data-testid="workspace-id">{workspaceId ?? "null"}</div>
      <div data-testid="item-id">{itemId ?? "null"}</div>
      <div data-testid="is-embedded">{isEmbedded ? "true" : "false"}</div>
    </div>
  );
}

describe("WorkloadContext", () => {
  beforeEach(() => {
    // Reset window.parent to ensure clean state
    Object.defineProperty(window, "parent", {
      writable: true,
      configurable: true,
      value: window,
    });
  });

  it("provides context values", () => {
    render(
      <WorkloadProvider>
        <TestComponent />
      </WorkloadProvider>
    );

    expect(screen.getByTestId("workspace-id")).toBeDefined();
    expect(screen.getByTestId("item-id")).toBeDefined();
    expect(screen.getByTestId("is-embedded")).toBeDefined();
  });

  it("provides standalone fallback when not embedded", async () => {
    // Ensure window.parent === window (not embedded)
    Object.defineProperty(window, "parent", {
      writable: true,
      configurable: true,
      value: window,
    });

    render(
      <WorkloadProvider>
        <TestComponent />
      </WorkloadProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("is-embedded").textContent).toBe("false");
      expect(screen.getByTestId("workspace-id").textContent).toBe("mock-workspace-id");
      expect(screen.getByTestId("item-id").textContent).toBe("mock-item-id");
    });
  });

  it("throws error when useWorkloadContext is used outside provider", () => {
    // Suppress console.error for this test
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => {
      render(<TestComponent />);
    }).toThrow("useWorkloadContext must be used within a WorkloadProvider");

    consoleSpy.mockRestore();
  });
});
