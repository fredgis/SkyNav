import { useCoAgent } from "@copilotkit/react-core";
import type { SkyNavAgentState } from "../lib/types";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "../lib/types";

export function useFleetState() {
  const { state, setState } = useCoAgent<SkyNavAgentState>({
    name: "skynav_agent",
    initialState: {
      selectedBalloonId: null,
      fleetData: [],
      activeAlerts: [],
      mapCenter: null,
      mapZoom: null,
      weatherLayers: {
        radar: false,
        wind: false,
        temperature: false,
        clouds: false,
      },
      activeTab: "map",
    },
  });

  // Derived values
  const selectedBalloon = state.selectedBalloonId
    ? state.fleetData.find((b) => b.balloon_id === state.selectedBalloonId)
    : null;

  const effectiveMapCenter = state.mapCenter || DEFAULT_MAP_CENTER;
  const effectiveMapZoom = state.mapZoom || DEFAULT_MAP_ZOOM;

  // Dispatch functions
  const selectBalloon = (balloonId: string | null) => {
    if (balloonId) {
      const balloon = state.fleetData.find((b) => b.balloon_id === balloonId);
      if (balloon) {
        setState({
          ...state,
          selectedBalloonId: balloonId,
          mapCenter: { lat: balloon.latitude, lng: balloon.longitude },
          mapZoom: 14,
        });
      } else {
        setState({ ...state, selectedBalloonId: balloonId });
      }
    } else {
      setState({ ...state, selectedBalloonId: null });
    }
  };

  const setMapView = (center: { lat: number; lng: number }, zoom: number) => {
    setState({ ...state, mapCenter: center, mapZoom: zoom });
  };

  const toggleWeatherLayer = (layer: keyof SkyNavAgentState["weatherLayers"]) => {
    setState({
      ...state,
      weatherLayers: {
        ...state.weatherLayers,
        [layer]: !state.weatherLayers[layer],
      },
    });
  };

  const setActiveTab = (tab: SkyNavAgentState["activeTab"]) => {
    setState({ ...state, activeTab: tab });
  };

  const updateFleetData = (fleetData: SkyNavAgentState["fleetData"]) => {
    setState({ ...state, fleetData });
  };

  const updateActiveAlerts = (activeAlerts: SkyNavAgentState["activeAlerts"]) => {
    setState({ ...state, activeAlerts });
  };

  return {
    state,
    selectedBalloon,
    effectiveMapCenter,
    effectiveMapZoom,
    selectBalloon,
    setMapView,
    toggleWeatherLayer,
    setActiveTab,
    updateFleetData,
    updateActiveAlerts,
  };
}
