import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OntologyDetail } from "./OntologyDetail";
import type { OntologyEntity } from "@/lib/types";

const mockEntity: OntologyEntity = {
  entity_type: "Balloon",
  id: "B-001",
  properties: {
    registration: "F-HBAL",
    envelope_volume_m3: 3000,
    max_payload_kg: 500,
    manufacturer: "Cameron Balloons",
  },
  relationships: {
    certified_pilots: ["P-001", "P-002"],
    flights: ["FL-001", "FL-002", "FL-003"],
  },
};

const mockEntities: OntologyEntity[] = [
  mockEntity,
  { entity_type: "Pilot", id: "P-001", properties: {}, relationships: {} },
  { entity_type: "Pilot", id: "P-002", properties: {}, relationships: {} },
  { entity_type: "Flight", id: "FL-001", properties: {}, relationships: {} },
  { entity_type: "Flight", id: "FL-002", properties: {}, relationships: {} },
  { entity_type: "Flight", id: "FL-003", properties: {}, relationships: {} },
];

const defaultProps = {
  entities: mockEntities,
  onNavigateToEntity: vi.fn(),
};

describe("OntologyDetail", () => {
  it("returns null when entity is null", () => {
    const { container } = render(
      <OntologyDetail entity={null} onClose={vi.fn()} {...defaultProps} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders entity type and ID in header", () => {
    render(<OntologyDetail entity={mockEntity} onClose={vi.fn()} {...defaultProps} />);

    expect(screen.getByText("Balloon")).toBeInTheDocument();
    expect(screen.getByText("B-001")).toBeInTheDocument();
  });

  it("renders properties section", () => {
    render(<OntologyDetail entity={mockEntity} onClose={vi.fn()} {...defaultProps} />);

    expect(screen.getByText("Properties")).toBeInTheDocument();
    expect(screen.getByText("F-HBAL")).toBeInTheDocument();
  });

  it("renders relationships section", () => {
    render(<OntologyDetail entity={mockEntity} onClose={vi.fn()} {...defaultProps} />);

    expect(screen.getByText("Relationships")).toBeInTheDocument();
    expect(screen.getByText("P-001")).toBeInTheDocument();
    expect(screen.getByText("P-002")).toBeInTheDocument();
    expect(screen.getByText("FL-001")).toBeInTheDocument();
  });

  it("calls onClose when close button is clicked", async () => {
    const onClose = vi.fn();
    render(<OntologyDetail entity={mockEntity} onClose={onClose} {...defaultProps} />);

    const closeButton = screen.getByRole("button", { name: /close panel/i });
    await userEvent.click(closeButton);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("displays entity icon", () => {
    render(<OntologyDetail entity={mockEntity} onClose={vi.fn()} {...defaultProps} />);

    expect(screen.getByText("🎈")).toBeInTheDocument();
  });

  it("handles empty relationships", () => {
    const entityWithoutRelations: OntologyEntity = {
      ...mockEntity,
      relationships: {},
    };
    render(<OntologyDetail entity={entityWithoutRelations} onClose={vi.fn()} {...defaultProps} />);

    expect(screen.queryByText("Relationships")).not.toBeInTheDocument();
  });

  it("calls onNavigateToEntity when clicking a relationship chip", async () => {
    const onNavigate = vi.fn();
    render(
      <OntologyDetail
        entity={mockEntity}
        onClose={vi.fn()}
        entities={mockEntities}
        onNavigateToEntity={onNavigate}
      />
    );

    const chip = screen.getByText("P-001");
    await userEvent.click(chip);

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "P-001", entity_type: "Pilot" })
    );
  });
});
