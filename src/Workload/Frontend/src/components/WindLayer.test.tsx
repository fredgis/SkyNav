import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { render } from "@testing-library/react";
import { MapContainer } from "react-leaflet";
import { WindLayer } from "./WindLayer";
import type { WindVector } from "@/lib/types";

// Mock requestAnimationFrame for tests
beforeAll(() => {
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(
    (callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    }
  );
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
});

afterAll(() => {
  vi.restoreAllMocks();
});

describe("WindLayer", () => {
  const mockVectors: WindVector[] = [
    {
      lat: 47.2,
      lon: 0.8,
      u: 5.0,
      v: 3.0,
      speed_kmh: 18.5,
      direction_deg: 120,
    },
    {
      lat: 47.3,
      lon: 0.9,
      u: 2.0,
      v: 1.5,
      speed_kmh: 8.5,
      direction_deg: 90,
    },
  ];

  it("renders without crashing when visible", () => {
    const { container } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={true} />
      </MapContainer>
    );
    expect(container).toBeTruthy();
  });

  it("does not render canvas when not visible", () => {
    const { container } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={false} />
      </MapContainer>
    );

    // Canvas should not be added to the map container
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeNull();
  });

  it("creates canvas element when visible", () => {
    const { container } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={true} />
      </MapContainer>
    );

    // Canvas should be added to the map container
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    expect(canvas?.style.position).toBe("absolute");
    expect(canvas?.style.pointerEvents).toBe("none");
  });

  it("cleans up canvas on unmount", () => {
    const { container, unmount } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={true} />
      </MapContainer>
    );

    const canvasBefore = container.querySelector("canvas");
    expect(canvasBefore).toBeTruthy();

    unmount();

    // Canvas should be removed after unmount
    const canvasAfter = container.querySelector("canvas");
    expect(canvasAfter).toBeNull();
  });

  it("cancels animation frame on unmount", () => {
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");

    const { unmount } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={true} />
      </MapContainer>
    );

    unmount();

    expect(cancelSpy).toHaveBeenCalled();
  });

  it("stops animation when visibility changes to false", () => {
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");

    const { rerender } = render(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={true} />
      </MapContainer>
    );

    rerender(
      <MapContainer center={[47.41, 0.98]} zoom={11}>
        <WindLayer vectors={mockVectors} visible={false} />
      </MapContainer>
    );

    expect(cancelSpy).toHaveBeenCalled();
  });
});
