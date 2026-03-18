import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { AgentSidebar } from "./AgentSidebar";

describe("AgentSidebar", () => {
  it("should render the headless chat sidebar", () => {
    render(<AgentSidebar />);

    expect(document.body).toBeTruthy();
  });
});
