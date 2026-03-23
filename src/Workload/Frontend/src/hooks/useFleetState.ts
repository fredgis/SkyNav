import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  selectionVersion: number;
  mapCommand: MapCommand | null;
  effectiveMapCenter: { lat: number; lng: number };
  effectiveMapZoom: number;
  selectBalloon: (balloonId: string | null) => void;
  clearSelectedBalloon: () => void;
  focusMap: (center: { lat: number; lng: number }, zoom: number) => void;
  centerFleet: () => void;
  setMapView: (center: { lat: number; lng: number }, zoom: number) => void;
  toggleWeatherLayer: (layer: keyof SkyNavAgentState["weatherLayers"]) => void;
  setActiveTab: (tab: SkyNavAgentState["activeTab"]) => void;
  updateFleetData: (fleetData: SkyNavAgentState["fleetData"]) => void;
  updateActiveAlerts: (activeAlerts: SkyNavAgentState["activeAlerts"]) => void;
}

export type FleetActionsValue = Pick<
  FleetStateValue,
  | "selectBalloon"
  | "clearSelectedBalloon"
  | "focusMap"
  | "centerFleet"
  | "setMapView"
  | "toggleWeatherLayer"
  | "setActiveTab"
  | "updateFleetData"
  | "updateActiveAlerts"
>;

export interface MapCommand {
  kind: "balloon" | "focus" | "fleet";
  version: number;
  balloonId?: string;
  center?: { lat: number; lng: number };
  zoom?: number;
}

const FleetStateContext = createContext<FleetStateValue | null>(null);
const FleetActionsContext = createContext<FleetActionsValue | null>(null);

interface SetStateOptions {
  syncAgent?: boolean;
}

function useFleetStateValue(): {
  stateValue: FleetStateValue;
  actionsValue: FleetActionsValue;
} {
  // AG-UI connection — syncs state TO the agent (not used for rendering)
  const { setState: setAgentState, state: agentState } = useCoAgent<SkyNavAgentState>({
    name: "skynav_agent",
    initialState: INITIAL_AGENT_STATE,
  });

  // Local display state — 100% immune to AG-UI STATE_DELTA cascades
  const [state, setLocalState] = useState<SkyNavAgentState>(INITIAL_AGENT_STATE);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [mapCommand, setMapCommand] = useState<MapCommand | null>(null);
  const actionVersionRef = useRef(0);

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
    (patch: Partial<SkyNavAgentState>, options?: SetStateOptions) => {
      const syncAgent = options?.syncAgent ?? true;
      setLocalState((prev) => {
        const next = { ...prev, ...patch };
        // Also sync to AG-UI agent state (so server knows current view)
        if (syncAgent) {
          try {
            setAgentState(next);
          } catch {
            /* best effort */
          }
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
    const version = actionVersionRef.current + 1;
    actionVersionRef.current = version;
    setSelectionVersion(version);
    if (balloonId) {
      const balloon = current.fleetData.find((b) => b.balloon_id === balloonId);
      if (balloon && Number.isFinite(balloon.latitude) && Number.isFinite(balloon.longitude)) {
        setMapCommand({ kind: "balloon", balloonId, version });
        setState({
          selectedBalloonId: balloonId,
          mapCenter: { lat: balloon.latitude, lng: balloon.longitude },
          mapZoom: 14,
        });
      } else {
        setMapCommand({ kind: "balloon", balloonId, version });
        setState({ selectedBalloonId: balloonId });
      }
    } else {
      setMapCommand(null);
      setState({ selectedBalloonId: null });
    }
  }, [setState]);

  const clearSelectedBalloon = useCallback(() => {
    setState({ selectedBalloonId: null });
  }, [setState]);

  const setMapView = useCallback((center: { lat: number; lng: number }, zoom: number) => {
    if (Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
      const version = actionVersionRef.current + 1;
      actionVersionRef.current = version;
      setSelectionVersion(version);
      setMapCommand({ kind: "focus", center, zoom, version });
      setState({ mapCenter: center, mapZoom: zoom });
    }
  }, [setState]);

  const focusMap = useCallback((center: { lat: number; lng: number }, zoom: number) => {
    if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) {
      return;
    }

    const version = actionVersionRef.current + 1;
    actionVersionRef.current = version;
    setSelectionVersion(version);
    setMapCommand({ kind: "focus", center, zoom, version });
    setState({
      selectedBalloonId: null,
      mapCenter: center,
      mapZoom: zoom,
    });
  }, [setState]);

  const centerFleet = useCallback(() => {
    const version = actionVersionRef.current + 1;
    actionVersionRef.current = version;
    setSelectionVersion(version);
    setMapCommand({ kind: "fleet", center: DEFAULT_MAP_CENTER, zoom: DEFAULT_MAP_ZOOM, version });
    setState({
      selectedBalloonId: null,
      mapCenter: DEFAULT_MAP_CENTER,
      mapZoom: DEFAULT_MAP_ZOOM,
    });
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
    // Fleet telemetry refreshes every 5s and does not need to be mirrored into
    // Copilot shared state on every poll.
    setState({ fleetData }, { syncAgent: false });
  }, [setState]);

  const updateActiveAlerts = useCallback((activeAlerts: SkyNavAgentState["activeAlerts"]) => {
    setState({ activeAlerts });
  }, [setState]);

  const actionsValue = useMemo<FleetActionsValue>(() => ({
    selectBalloon,
    clearSelectedBalloon,
    focusMap,
    centerFleet,
    setMapView,
    toggleWeatherLayer,
    setActiveTab,
    updateFleetData,
    updateActiveAlerts,
  }), [
    clearSelectedBalloon,
    centerFleet,
    focusMap,
    selectBalloon,
    setActiveTab,
    setMapView,
    toggleWeatherLayer,
    updateActiveAlerts,
    updateFleetData,
  ]);

  const stateValue = useMemo<FleetStateValue>(() => ({
    state,
    selectedBalloon,
    selectionVersion,
    mapCommand,
    effectiveMapCenter,
    effectiveMapZoom,
    selectBalloon,
    clearSelectedBalloon,
    focusMap,
    centerFleet,
    setMapView,
    toggleWeatherLayer,
    setActiveTab,
    updateFleetData,
    updateActiveAlerts,
  }), [
    clearSelectedBalloon,
    centerFleet,
    effectiveMapCenter,
    effectiveMapZoom,
    focusMap,
    mapCommand,
    selectBalloon,
    selectedBalloon,
    selectionVersion,
    setActiveTab,
    setMapView,
    state,
    toggleWeatherLayer,
    updateActiveAlerts,
    updateFleetData,
  ]);

  return {
    stateValue,
    actionsValue,
  };
}

export function FleetStateProvider({ children }: { children: ReactNode }) {
  const { stateValue, actionsValue } = useFleetStateValue();
  return createElement(
    FleetActionsContext.Provider,
    { value: actionsValue },
    createElement(FleetStateContext.Provider, { value: stateValue }, children)
  );
}

export function useFleetState() {
  const context = useContext(FleetStateContext);
  if (!context) {
    throw new Error("useFleetState must be used within FleetStateProvider");
  }

  return context;
}

export function useFleetActions() {
  const context = useContext(FleetActionsContext);
  if (!context) {
    throw new Error("useFleetActions must be used within FleetStateProvider");
  }

  return context;
}
