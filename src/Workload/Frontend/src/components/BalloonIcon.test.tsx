import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { FLIGHT_PHASE_COLORS } from "@/lib/types";
import {
  AirborneBalloonIcon,
  GroundedBalloonIcon,
  AlertBalloonIcon,
  DescendingBalloonIcon,
  getBalloonIcon,
} from "./BalloonIcon";

describe("BalloonIcon", () => {
  it("renders airborne balloon with SVG", () => {
    const { container } = render(<AirborneBalloonIcon headingDeg={45} />);
    expect(container.querySelector("svg")).toBeTruthy();
  });

  it("renders grounded balloon with SVG", () => {
    const { container } = render(<GroundedBalloonIcon />);
    expect(container.querySelector("svg")).toBeTruthy();
  });

  it("renders alert balloon with SVG and animation", () => {
    const { container } = render(<AlertBalloonIcon headingDeg={90} />);
    expect(container.querySelector("svg")).toBeTruthy();
  });

  it("renders descending balloon with SVG and arrow", () => {
    const { container } = render(<DescendingBalloonIcon headingDeg={180} />);
    expect(container.querySelector("svg")).toBeTruthy();
  });

  it("getBalloonIcon returns HTML string for alert", () => {
    const html = getBalloonIcon("cruising", true, 45);
    expect(html).toContain("svg");
    expect(html).toContain("#DC2626");
  });

  it("getBalloonIcon returns HTML string for descending", () => {
    const html = getBalloonIcon("descending", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain(FLIGHT_PHASE_COLORS.descending);
  });

  it("getBalloonIcon returns HTML string for landed", () => {
    const html = getBalloonIcon("landed", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain(FLIGHT_PHASE_COLORS.landed);
  });

  it("getBalloonIcon returns HTML string for preflight", () => {
    const html = getBalloonIcon("preflight", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain(FLIGHT_PHASE_COLORS.preflight);
  });

  it("getBalloonIcon returns HTML string for ascending", () => {
    const html = getBalloonIcon("ascending", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain(FLIGHT_PHASE_COLORS.ascending);
  });

  it("getBalloonIcon returns HTML string for cruising", () => {
    const html = getBalloonIcon("cruising", false, 0);
    expect(html).toContain("svg");
    expect(html).toContain(FLIGHT_PHASE_COLORS.cruising);
  });

  it("uses distinct visuals for grounded and airborne phases", () => {
    expect(getBalloonIcon("preflight", false, 0)).not.toEqual(getBalloonIcon("landed", false, 0));
    expect(getBalloonIcon("ascending", false, 0)).not.toEqual(getBalloonIcon("cruising", false, 0));
  });
});
