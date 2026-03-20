import { useState, useEffect } from "react";
import { Tab, TabList } from "@fluentui/react-components";
import { FleetMap } from "./components/FleetMap";
import { BalloonDetail } from "./components/BalloonDetail";
import { StatusBar } from "./components/StatusBar";
import { MapToolbar } from "./components/MapToolbar";
import { OntologyViewer } from "./components/OntologyViewer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useTelemetry } from "./hooks/useTelemetry";
import { useFleetState } from "./hooks/useFleetState";
import { useBalloonTrajectory } from "./hooks/useBalloonTrajectory";
import { FLIGHT_PHASES, type FlightPhase } from "@/lib/types";

function App() {
  // Agent-managed state (primary data source — populated via STATE_DELTA from agent)
  const {
    state,
    selectedBalloon,
    selectionVersion,
    mapCommand,
    effectiveMapCenter,
    effectiveMapZoom,
    selectBalloon,
    clearSelectedBalloon,
    centerFleet,
    setActiveTab,
    updateFleetData,
  } = useFleetState();

  const isMapTabActive = state.activeTab === "map";

  // Poll telemetry only while the map tab is visible.
  const { balloons: polledBalloons, lastUpdate } = useTelemetry(isMapTabActive);

  // Trajectory for selected balloon
  const { trajectory, isLoading: trajectoryLoading, pushTelemetry } = useBalloonTrajectory(state.selectedBalloonId);

  // Debug: log when selection changes
  useEffect(() => {
    if (state.selectedBalloonId) {
      console.log("[App] Balloon selected:", state.selectedBalloonId, "trajectory points:", trajectory.length, "loading:", trajectoryLoading);
    }
  }, [state.selectedBalloonId, trajectory.length, trajectoryLoading]);

  // UI-only local state (not shared with agent)
  const [activeFilters, setActiveFilters] = useState<Set<FlightPhase>>(() => new Set(FLIGHT_PHASES));
  const [searchQuery, setSearchQuery] = useState("");

  // Feed polled telemetry into agent state as a fallback data source
  useEffect(() => {
    if (isMapTabActive && polledBalloons.length > 0) {
      updateFleetData(polledBalloons);
      // Also accumulate into trajectory local buffer
      pushTelemetry(polledBalloons);
    }
  }, [isMapTabActive, polledBalloons, updateFleetData, pushTelemetry]);

  // Use agent state as the source of truth for balloons
  const balloons = state.fleetData ?? [];

  // Filter balloons by phase and search query
  const filteredBalloons = balloons.filter((balloon) => {
    const phaseMatch = activeFilters.has(balloon.flight_phase);
    const searchMatch =
      searchQuery === "" ||
      (balloon.balloon_id ?? "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (balloon.pilot_name ?? "").toLowerCase().includes(searchQuery.toLowerCase());
    return phaseMatch && searchMatch;
  });

  function handleFilterToggle(phase: FlightPhase) {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(phase)) {
        next.delete(phase);
      } else {
        next.add(phase);
      }
      return next;
    });
  }

  function handleCenterFleet() {
    centerFleet();
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      {/* Top Tab Bar */}
      <div style={{ borderBottom: "1px solid #E5E7EB" }}>
        <TabList
          selectedValue={state.activeTab}
          onTabSelect={(_, data) => setActiveTab(data.value as "map" | "ontology")}
        >
          <Tab value="map">Map View</Tab>
          <Tab value="ontology">Ontology View</Tab>
        </TabList>
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <ErrorBoundary>
        {isMapTabActive && (
          <>
            <MapToolbar
              activeFilters={activeFilters}
              onFilterToggle={handleFilterToggle}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onCenterFleet={handleCenterFleet}
            />

            <div style={{ flex: 1, position: "relative" }}>
              {/* Map Area */}
              <div style={{ position: "absolute", inset: 0 }}>
                <FleetMap
                  balloons={filteredBalloons}
                  selectedBalloonId={state.selectedBalloonId}
                  selectionVersion={selectionVersion}
                  mapCommand={mapCommand}
                  onBalloonClick={selectBalloon}
                  mapCenter={effectiveMapCenter}
                  mapZoom={effectiveMapZoom}
                  trajectory={trajectory}
                />
              </div>

              {/* Trajectory loading indicator */}
              {trajectoryLoading && (
                <div style={{
                  position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)",
                  background: "rgba(59,130,246,0.9)", color: "white", padding: "6px 16px",
                  borderRadius: 20, fontSize: 12, fontWeight: 600, zIndex: 1000,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                }}>
                  Loading trajectory…
                </div>
              )}

              {/* Detail Panel (slides in from right) */}
              {selectedBalloon && (
                <BalloonDetail
                  balloon={selectedBalloon}
                  onClose={clearSelectedBalloon}
                />
              )}
            </div>
          </>
        )}

        {state.activeTab === "ontology" && (
          <OntologyViewer visible={state.activeTab === "ontology"} />
        )}
        </ErrorBoundary>
      </div>

      {/* Status Bar */}
      <StatusBar balloons={balloons} alerts={state.activeAlerts ?? []} lastUpdate={lastUpdate} />
    </div>
  );
}

export default App;
