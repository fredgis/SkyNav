import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  AirborneBalloonIcon,
  GroundedBalloonIcon,
  AlertBalloonIcon,
  DescendingBalloonIcon,
  getBalloonIcon,
} from "./BalloonIcon";

describe("BalloonIcon", () => {
  it("renders airborne balloon with SVG", () => {
    render(<AirborneBalloonIcon headingDeg={45} />);
    const svg = screen.getByRole("img", { hidden: true });
    expect(svg).toBeTruthy();
  });

  it("renders grounded balloon with SVG", () => {
    render(<GroundedBalloonIcon />);
    const svg = screen.getByRole("img", { hidden: true });
    expect(svg).toBeTruthy();
  });

  it("renders alert balloon with SVG and animation", () => {
    render(<AlertBalloonIcon headingDeg={90} />);
    const svg = screen.getByRole("img", { hidden: true });
    expect(svg).toBeTruthy();
  });

  it("renders descending balloon with SVG and arrow", () => {
    render(<DescendingBalloonIcon headingDeg={180} />);
    const svg = screen.getByRole("img", { hidden: true });
    expect(svg).toBeTruthy();
  });

  it("getBalloonIcon returns HTML string for alert", () => {
    const html = getBalloonIcon("cruising", true, 45);
    expect(html).toContain("svg");
    expect(html).toContain("#DC2626");
  });

  it("getBalloonIcon returns HTML string for descending", () => {
    const html = getBalloonIcon("descending", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain("#F59E0B");
  });

  it("getBalloonIcon returns HTML string for grounded", () => {
    const html = getBalloonIcon("landed", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain("#9CA3AF");
  });

  it("getBalloonIcon returns HTML string for airborne", () => {
    const html = getBalloonIcon("ascending", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain("#EF4444");
  });
});
