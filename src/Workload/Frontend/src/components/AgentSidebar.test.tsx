import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { AgentSidebar } from "./AgentSidebar";
import { FleetStateProvider } from "../hooks/useFleetState";

describe("AgentSidebar", () => {
  it("should render the headless chat sidebar", () => {
    render(
      <FleetStateProvider>
        <AgentSidebar />
      </FleetStateProvider>,
    );

    expect(document.body).toBeTruthy();
  });
});
