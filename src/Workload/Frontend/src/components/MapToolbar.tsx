import { Button, Input, Toolbar, ToolbarButton } from "@fluentui/react-components";
import { Search24Regular, Target24Regular } from "@fluentui/react-icons";
import { FLIGHT_PHASES, FLIGHT_PHASE_COLORS, type FlightPhase } from "@/lib/types";

interface MapToolbarProps {
  activeFilters: Set<FlightPhase>;
  onFilterToggle: (phase: FlightPhase) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onCenterFleet: () => void;
}

export function MapToolbar({
  activeFilters,
  onFilterToggle,
  searchQuery,
  onSearchChange,
  onCenterFleet,
}: MapToolbarProps) {
  return (
    <Toolbar
      style={{
        padding: "12px 16px",
        background: "white",
        borderBottom: "1px solid #E5E7EB",
        display: "flex",
        gap: "12px",
        flexWrap: "wrap",
      }}
    >
      {/* Search */}
      <Input
        placeholder="Search balloon by ID or name..."
        contentBefore={<Search24Regular />}
        value={searchQuery}
        onChange={(_, data) => onSearchChange(data.value)}
        style={{ minWidth: "240px" }}
      />

      {/* Phase Filters */}
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <span style={{ fontSize: "0.875rem", color: "#6B7280", fontWeight: 500 }}>
          Filter:
        </span>
        {FLIGHT_PHASES.map((phase) => (
          <ToolbarButton
            key={phase}
            appearance={activeFilters.has(phase) ? "primary" : "subtle"}
            onClick={() => onFilterToggle(phase)}
            style={{
              borderRadius: "16px",
              padding: "4px 12px",
              fontSize: "0.813rem",
              background: activeFilters.has(phase)
                ? FLIGHT_PHASE_COLORS[phase]
                : undefined,
              color: activeFilters.has(phase) ? "white" : "#6B7280",
            }}
          >
            {phase}
          </ToolbarButton>
        ))}
      </div>

      {/* Center Fleet Button */}
      <Button
        appearance="outline"
        icon={<Target24Regular />}
        onClick={onCenterFleet}
        style={{ marginLeft: "auto" }}
      >
        Center Fleet
      </Button>
    </Toolbar>
  );
}
