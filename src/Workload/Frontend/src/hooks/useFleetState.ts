import { createContext, createElement, useCallback, useContext, useRef, useState, useEffect, type ReactNode } from "react";
import { useCoAgent } from "@copilotkit/react-core";
import type { SkyNavAgentState } from "../lib/types";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, INITIAL_AGENT_STATE } from "../lib/types";

/** Returns true only for non-null objects with finite lat and lng */
function isValidLatLng(c: { lat: number; lng: number } | null | undefined): c is { lat: number; lng: number } {
  return c != null && Number.isFinite(c.lat) && Number.isFinite(c.lng);
}

export interface FleetStateValue {
  state: SkyNavAgentState;
  selectedBalloon: SkyNavAgentState["fleetData"][number] | null;
  effectiveMapCenter: { lat: number; lng: number };
  effectiveMapZoom: number;
  selectBalloon: (balloonId: string | null) => void;
  setMapView: (center: { lat: number; lng: number }, zoom: number) => void;
  toggleWeatherLayer: (layer: keyof SkyNavAgentState["weatherLayers"]) => void;
  setActiveTab: (tab: SkyNavAgentState["activeTab"]) => void;
  updateFleetData: (fleetData: SkyNavAgentState["fleetData"]) => void;
  updateActiveAlerts: (activeAlerts: SkyNavAgentState["activeAlerts"]) => void;
}

const FleetStateContext = createContext<FleetStateValue | null>(null);

function useFleetStateValue(): FleetStateValue {
  // AG-UI connection — syncs state TO the agent (not used for rendering)
  const { setState: setAgentState, state: agentState } = useCoAgent<SkyNavAgentState>({
    name: "skynav_agent",
    initialState: INITIAL_AGENT_STATE,
  });

  // Local display state — 100% immune to AG-UI STATE_DELTA cascades
  const [state, setLocalState] = useState<SkyNavAgentState>(INITIAL_AGENT_STATE);

  // Keep a ref that always holds the latest state so dispatch closures
  // never read a stale render-cycle snapshot.
  const stateRef = useRef(state);
  stateRef.current = state;

  // Sync agent STATE_DELTA into local state (one-way: agent → local)
  const prevAgentRef = useRef(agentState);
  useEffect(() => {
    if (agentState !== prevAgentRef.current) {
      prevAgentRef.current = agentState;
      // Only accept fleet data and alerts from the agent (it cannot override UI tabs)
      if (agentState.fleetData?.length > 0) {
        setLocalState((prev) => ({
          ...prev,
          fleetData: agentState.fleetData,
          activeAlerts: agentState.activeAlerts ?? prev.activeAlerts,
        }));
      }
    }
  }, [agentState]);

  // setState: updates local + syncs to agent (best effort)
  const setState = useCallback(
    (patch: Partial<SkyNavAgentState>) => {
      setLocalState((prev) => {
        const next = { ...prev, ...patch };
        // Also sync to AG-UI agent state (so server knows current view)
        try {
          setAgentState(next);
        } catch {
          /* best effort */
        }
        return next;
      });
    },
    [setAgentState],
  );

  // Derived values
  const selectedBalloon = state.selectedBalloonId
    ? ((state.fleetData ?? []).find((b) => b.balloon_id === state.selectedBalloonId) ?? null)
    : null;

  const effectiveMapCenter = isValidLatLng(state.mapCenter) ? state.mapCenter! : DEFAULT_MAP_CENTER;
  const effectiveMapZoom = state.mapZoom || DEFAULT_MAP_ZOOM;

  // Dispatch functions

  const selectBalloon = useCallback((balloonId: string | null) => {
    const current = stateRef.current;
    if (balloonId) {
      const balloon = current.fleetData.find((b) => b.balloon_id === balloonId);
      if (balloon && Number.isFinite(balloon.latitude) && Number.isFinite(balloon.longitude)) {
        setState({
          selectedBalloonId: balloonId,
          mapCenter: { lat: balloon.latitude, lng: balloon.longitude },
          mapZoom: 14,
        });
      } else {
        setState({ selectedBalloonId: balloonId });
      }
    } else {
      setState({ selectedBalloonId: null });
    }
  }, [setState]);

  const setMapView = useCallback((center: { lat: number; lng: number }, zoom: number) => {
    if (Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
      setState({ mapCenter: center, mapZoom: zoom });
    }
  }, [setState]);

  const toggleWeatherLayer = useCallback((layer: keyof SkyNavAgentState["weatherLayers"]) => {
    const current = stateRef.current;
    setState({
      weatherLayers: {
        ...current.weatherLayers,
        [layer]: !current.weatherLayers[layer],
      },
    });
  }, [setState]);

  const setActiveTab = useCallback((tab: SkyNavAgentState["activeTab"]) => {
    setState({ activeTab: tab });
  }, [setState]);

  const updateFleetData = useCallback((fleetData: SkyNavAgentState["fleetData"]) => {
    setState({ fleetData });
  }, [setState]);

  const updateActiveAlerts = useCallback((activeAlerts: SkyNavAgentState["activeAlerts"]) => {
    setState({ activeAlerts });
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

export function FleetStateProvider({ children }: { children: ReactNode }) {
  const value = useFleetStateValue();
  return createElement(FleetStateContext.Provider, { value }, children);
}

export function useFleetState() {
  const context = useContext(FleetStateContext);
  if (!context) {
    throw new Error("useFleetState must be used within FleetStateProvider");
  }

  return context;
}
