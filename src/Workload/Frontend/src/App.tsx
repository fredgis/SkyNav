import { useState } from "react";
import { FluentProvider, webLightTheme, Tab, TabList } from "@fluentui/react-components";
import { FleetMap } from "./components/FleetMap";
import { BalloonDetail } from "./components/BalloonDetail";
import { StatusBar } from "./components/StatusBar";
import { MapToolbar } from "./components/MapToolbar";
import { useTelemetry } from "./hooks/useTelemetry";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, type FlightPhase } from "@/lib/types";

function App() {
  const { balloons, lastUpdate, isConnected } = useTelemetry();
  const [selectedBalloonId, setSelectedBalloonId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("map");
  const [activeFilters, setActiveFilters] = useState<Set<FlightPhase>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [mapCenter, setMapCenter] = useState(DEFAULT_MAP_CENTER);
  const [mapZoom, setMapZoom] = useState(DEFAULT_MAP_ZOOM);

  const selectedBalloon = balloons.find((b) => b.balloon_id === selectedBalloonId) || null;

  // Filter balloons by phase and search query
  const filteredBalloons = balloons.filter((balloon) => {
    const phaseMatch =
      activeFilters.size === 0 || activeFilters.has(balloon.flight_phase);
    const searchMatch =
      searchQuery === "" ||
      balloon.balloon_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      balloon.pilot_name.toLowerCase().includes(searchQuery.toLowerCase());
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
    setMapCenter(DEFAULT_MAP_CENTER);
    setMapZoom(DEFAULT_MAP_ZOOM);
    setSelectedBalloonId(null);
  }

  return (
    <FluentProvider theme={webLightTheme}>
      <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
        {/* Top Tab Bar */}
        <div style={{ borderBottom: "1px solid #E5E7EB" }}>
          <TabList
            selectedValue={activeTab}
            onTabSelect={(_, data) => setActiveTab(data.value as string)}
          >
            <Tab value="map">Map View</Tab>
            <Tab value="ontology">Ontology View</Tab>
          </TabList>
        </div>

        {/* Main Content */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          {activeTab === "map" && (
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
                    selectedBalloonId={selectedBalloonId}
                    onBalloonClick={setSelectedBalloonId}
                    mapCenter={mapCenter}
                    mapZoom={mapZoom}
                  />
                </div>

                {/* Detail Panel (slides in from right) */}
                {selectedBalloon && (
                  <BalloonDetail
                    balloon={selectedBalloon}
                    onClose={() => setSelectedBalloonId(null)}
                  />
                )}
              </div>
            </>
          )}

          {activeTab === "ontology" && (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ textAlign: "center", color: "#6B7280" }}>
                <h2>Ontology View</h2>
                <p>Entity graph and relationships will be displayed here (Phase 2)</p>
              </div>
            </div>
          )}
        </div>

        {/* Status Bar */}
        <StatusBar balloons={balloons} alerts={[]} lastUpdate={lastUpdate} />
      </div>
    </FluentProvider>
  );
}

export default App;
