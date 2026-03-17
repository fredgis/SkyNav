import { useCallback, useRef } from "react";
import { useCoAgent } from "@copilotkit/react-core";
import type { SkyNavAgentState } from "../lib/types";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, INITIAL_AGENT_STATE } from "../lib/types";

export function useFleetState() {
  const { state, setState } = useCoAgent<SkyNavAgentState>({
    name: "skynav_agent",
    initialState: INITIAL_AGENT_STATE,
  });

  // Keep a ref that always holds the latest state so dispatch closures
  // never read a stale render-cycle snapshot.
  const stateRef = useRef(state);
  stateRef.current = state;

  // Derived values
  const selectedBalloon = state.selectedBalloonId
    ? (state.fleetData ?? []).find((b) => b.balloon_id === state.selectedBalloonId)
    : null;

  const effectiveMapCenter = state.mapCenter || DEFAULT_MAP_CENTER;
  const effectiveMapZoom = state.mapZoom || DEFAULT_MAP_ZOOM;

  // Dispatch functions — all read from stateRef.current to avoid stale closures.
  // setState is stable across renders, so these callbacks never go stale.

  const selectBalloon = useCallback((balloonId: string | null) => {
    const current = stateRef.current;
    if (balloonId) {
      const balloon = current.fleetData.find((b) => b.balloon_id === balloonId);
      if (balloon) {
        setState({
          ...current,
          selectedBalloonId: balloonId,
          mapCenter: { lat: balloon.latitude, lng: balloon.longitude },
          mapZoom: 14,
        });
      } else {
        setState({ ...current, selectedBalloonId: balloonId });
      }
    } else {
      setState({ ...current, selectedBalloonId: null });
    }
  }, [setState]);

  const setMapView = useCallback((center: { lat: number; lng: number }, zoom: number) => {
    const current = stateRef.current;
    setState({ ...current, mapCenter: center, mapZoom: zoom });
  }, [setState]);

  const toggleWeatherLayer = useCallback((layer: keyof SkyNavAgentState["weatherLayers"]) => {
    const current = stateRef.current;
    setState({
      ...current,
      weatherLayers: {
        ...current.weatherLayers,
        [layer]: !current.weatherLayers[layer],
      },
    });
  }, [setState]);

  const setActiveTab = useCallback((tab: SkyNavAgentState["activeTab"]) => {
    const current = stateRef.current;
    setState({ ...current, activeTab: tab });
  }, [setState]);

  const updateFleetData = useCallback((fleetData: SkyNavAgentState["fleetData"]) => {
    const current = stateRef.current;
    setState({ ...current, fleetData });
  }, [setState]);

  const updateActiveAlerts = useCallback((activeAlerts: SkyNavAgentState["activeAlerts"]) => {
    const current = stateRef.current;
    setState({ ...current, activeAlerts });
  }, [setState]);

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
