import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OntologyGraph } from "./OntologyGraph";
import type { OntologyEntity, OntologyRelationship } from "@/lib/types";

const mockEntities: OntologyEntity[] = [
  {
    entity_type: "Balloon",
    id: "B-001",
    properties: { registration: "F-HBAL", envelope_volume_m3: 3000 },
    relationships: { pilots: ["P-001"] },
  },
  {
    entity_type: "Pilot",
    id: "P-001",
    properties: { name: "Jean Dupont", license_number: "PPL-001" },
    relationships: { balloons: ["B-001"] },
  },
  {
    entity_type: "Flight",
    id: "FL-001",
    properties: { date: "2024-01-15" },
    relationships: { balloon: ["B-001"], pilot: ["P-001"] },
  },
  {
    entity_type: "Site",
    id: "S-001",
    properties: { name: "Amboise", lat: 47.41, lon: 0.98 },
    relationships: {},
  },
  {
    entity_type: "RestrictedZone",
    id: "RZ-001",
    properties: { name: "Military Zone" },
    relationships: {},
  },
  {
    entity_type: "WeatherWindow",
    id: "WW-001",
    properties: { start_time: "2024-01-15T06:00:00Z" },
    relationships: {},
  },
];

const mockRelationships: OntologyRelationship[] = [
  {
    source_type: "Balloon",
    target_type: "Pilot",
    relation_type: "many_to_many",
    relation_name: "pilots",
  },
  {
    source_type: "Flight",
    target_type: "Balloon",
    relation_type: "one_to_many",
    relation_name: "balloon",
  },
];

describe("OntologyGraph", () => {
  it("renders SVG with entity nodes", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <OntologyGraph
        entities={mockEntities}
        relationships={mockRelationships}
        selectedEntityId={null}
        onSelect={onSelect}
      />
    );

    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
  });

  it("renders all 6 entity types", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <OntologyGraph
        entities={mockEntities}
        relationships={mockRelationships}
        selectedEntityId={null}
        onSelect={onSelect}
      />
    );

    const circles = container.querySelectorAll("circle");
    expect(circles.length).toBe(6);
  });

  it("calls onSelect when node is clicked", async () => {
    const onSelect = vi.fn();
    const { container } = render(
      <OntologyGraph
        entities={mockEntities}
        relationships={mockRelationships}
        selectedEntityId={null}
        onSelect={onSelect}
      />
    );

    const node = container.querySelector("g[style*='cursor: pointer']");
    expect(node).toBeTruthy();

    if (node) {
      await userEvent.click(node);
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ entity_type: expect.any(String) })
      );
    }
  });

  it("highlights selected node with glow filter", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <OntologyGraph
        entities={mockEntities}
        relationships={mockRelationships}
        selectedEntityId="Balloon-B-001"
        onSelect={onSelect}
      />
    );

    const circles = container.querySelectorAll("circle");
    const selectedCircle = Array.from(circles).find(
      (circle) => circle.getAttribute("filter") === "url(#node-glow)"
    );
    expect(selectedCircle).toBeTruthy();
  });

  it("renders relationship edges as paths", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <OntologyGraph
        entities={mockEntities}
        relationships={mockRelationships}
        selectedEntityId={null}
        onSelect={onSelect}
      />
    );

    const edges = container.querySelectorAll(".ontology-edge");
    expect(edges.length).toBeGreaterThan(0);
  });
});
