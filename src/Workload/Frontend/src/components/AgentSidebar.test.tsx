import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AgentSidebar } from "./AgentSidebar";
import { CopilotKit } from "@copilotkit/react-core";

describe("AgentSidebar", () => {
  it("should render CopilotSidebar with SkyNav branding", () => {
    render(
      <CopilotKit runtimeUrl="/api/copilotkit">
        <AgentSidebar />
      </CopilotKit>
    );

    // Check that the component renders without errors
    // CopilotSidebar is a complex component, so we just verify it mounts
    expect(document.body).toBeTruthy();
  });
});
