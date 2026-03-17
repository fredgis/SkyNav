import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { WorkloadProvider, useWorkloadClient } from "./WorkloadContext";

// Mock @ms-fabric/workload-client
vi.mock("@ms-fabric/workload-client", () => ({
  createWorkloadClient: () => ({
    auth: { acquireAccessToken: vi.fn() },
    navigation: { onNavigate: vi.fn() },
    action: { onAction: vi.fn() },
    page: { open: vi.fn() },
    notification: { open: vi.fn() },
  }),
}));

function TestComponent(): JSX.Element {
  const client = useWorkloadClient();
  return <div data-testid="has-client">{client ? "yes" : "no"}</div>;
}

describe("WorkloadContext", () => {
  it("provides workloadClient via context", () => {
    const mockClient = {
      auth: { acquireAccessToken: vi.fn() },
      navigation: { onNavigate: vi.fn() },
      action: { onAction: vi.fn() },
      page: { open: vi.fn() },
      notification: { open: vi.fn() },
    } as any;

    render(
      <WorkloadProvider workloadClient={mockClient}>
        <TestComponent />
      </WorkloadProvider>
    );

    expect(screen.getByTestId("has-client").textContent).toBe("yes");
  });

  it("throws error when useWorkloadClient is used outside provider", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => {
      render(<TestComponent />);
    }).toThrow("useWorkloadClient must be used within a WorkloadProvider");

    consoleSpy.mockRestore();
  });
});
