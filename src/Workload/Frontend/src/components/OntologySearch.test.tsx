import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OntologySearch } from "./OntologySearch";
import type { OntologyEntity } from "@/lib/types";

const mockEntities: OntologyEntity[] = [
  {
    entity_type: "Balloon",
    id: "B-001",
    properties: { registration: "F-HBAL", name: "Sky Explorer" },
    relationships: {},
  },
  {
    entity_type: "Balloon",
    id: "B-002",
    properties: { registration: "F-HBON", name: "Cloud Dancer" },
    relationships: {},
  },
  {
    entity_type: "Pilot",
    id: "P-001",
    properties: { name: "Jean Dupont", license: "PPL-001" },
    relationships: {},
  },
  {
    entity_type: "Site",
    id: "S-001",
    properties: { name: "Amboise Landing", location: "Loire Valley" },
    relationships: {},
  },
];

describe("OntologySearch", () => {
  it("renders search box", () => {
    render(<OntologySearch entities={mockEntities} onSelect={vi.fn()} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i);
    expect(searchBox).toBeInTheDocument();
  });

  it("filters entities by ID", async () => {
    render(<OntologySearch entities={mockEntities} onSelect={vi.fn()} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i);
    await userEvent.type(searchBox, "B-001");

    expect(screen.getByText("B-001")).toBeInTheDocument();
    expect(screen.queryByText("B-002")).toBeInTheDocument();
  });

  it("filters entities by type", async () => {
    render(<OntologySearch entities={mockEntities} onSelect={vi.fn()} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i);
    await userEvent.type(searchBox, "Pilot");

    expect(screen.getByText("P-001")).toBeInTheDocument();
    expect(screen.queryByText("B-001")).not.toBeInTheDocument();
  });

  it("filters entities by property value", async () => {
    render(<OntologySearch entities={mockEntities} onSelect={vi.fn()} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i);
    await userEvent.type(searchBox, "Jean Dupont");

    expect(screen.getByText("P-001")).toBeInTheDocument();
  });

  it("calls onSelect when entity is clicked", async () => {
    const onSelect = vi.fn();
    render(<OntologySearch entities={mockEntities} onSelect={onSelect} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i);
    await userEvent.type(searchBox, "B-001");

    const result = screen.getByText("B-001");
    await userEvent.click(result);

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "B-001" })
    );
  });

  it("clears search after selection", async () => {
    const onSelect = vi.fn();
    render(<OntologySearch entities={mockEntities} onSelect={onSelect} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i) as HTMLInputElement;
    await userEvent.type(searchBox, "B-001");

    const result = screen.getByText("B-001");
    await userEvent.click(result);

    expect(searchBox.value).toBe("");
  });

  it("shows no results for empty query", () => {
    render(<OntologySearch entities={mockEntities} onSelect={vi.fn()} />);

    expect(screen.queryByText("B-001")).not.toBeInTheDocument();
  });

  it("is case-insensitive", async () => {
    render(<OntologySearch entities={mockEntities} onSelect={vi.fn()} />);

    const searchBox = screen.getByPlaceholderText(/search entities/i);
    await userEvent.type(searchBox, "balloon");

    expect(screen.getByText("B-001")).toBeInTheDocument();
    expect(screen.getByText("B-002")).toBeInTheDocument();
  });
});
