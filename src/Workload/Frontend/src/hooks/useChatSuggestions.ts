import { useCopilotChatSuggestions } from "@copilotkit/react-core";
import { useFleetState } from "./useFleetState";

export function useChatSuggestions(): void {
  const { state } = useFleetState();

  const fleetData = state.fleetData ?? [];
  const activeAlerts = state.activeAlerts ?? [];

  // Build context-aware instructions for the suggestion engine.
  // The hook is called unconditionally; only the instructions change.
  let instructions: string;

  if (state.selectedBalloonId) {
    const balloon = fleetData.find((b) => b.balloon_id === state.selectedBalloonId);
    if (balloon) {
      instructions = `The user is viewing balloon ${balloon.balloon_id} (pilot: ${balloon.pilot_name}, phase: ${balloon.flight_phase}). Suggest actions like showing weather, viewing flight history, or recommending a landing site for this balloon.`;
    } else {
      instructions = "Suggest balloon fleet management actions such as checking telemetry, viewing weather, or planning a flight.";
    }
  } else if (activeAlerts.length > 0) {
    const criticalAlert = activeAlerts.find((a) => a.severity === "critical");
    if (criticalAlert) {
      instructions = `There is a critical alert on balloon ${criticalAlert.balloon_id}. Suggest actions like recommending an action for this alert, checking wind at lower altitude, or showing the balloon on the map.`;
    } else {
      instructions = `There are ${activeAlerts.length} active alerts. Suggest actions like showing all active alerts, recommending landing sites, or reviewing balloon status.`;
    }
  } else if (fleetData.length > 0) {
    instructions = "The fleet has active balloons. Suggest actions like planning a flight for tomorrow morning, showing the weather forecast for Loire Valley, or checking restricted zones.";
  } else {
    instructions = "No fleet data is available yet. Suggest getting started: ask where the balloons are, plan a flight, show the ontology, or check the weather.";
  }

  useCopilotChatSuggestions(
    { instructions, minSuggestions: 2, maxSuggestions: 4 },
    [state.selectedBalloonId, activeAlerts.length, fleetData.length],
  );
}
