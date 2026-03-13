import { useCopilotChatSuggestions } from "@copilotkit/react-core";
import { useFleetState } from "./useFleetState";
import { useEffect } from "react";

export function useChatSuggestions() {
  const { state } = useFleetState();
  const { setSuggestions } = useCopilotChatSuggestions();

  useEffect(() => {
    const suggestions: string[] = [];

    // Context-aware suggestions based on current state
    if (state.selectedBalloonId) {
      const balloon = state.fleetData.find((b) => b.balloon_id === state.selectedBalloonId);
      if (balloon) {
        suggestions.push(`Show weather for ${balloon.balloon_id}`);
        suggestions.push(`Show flight history for ${balloon.balloon_id}`);
        suggestions.push(`Recommend a landing site for ${balloon.balloon_id}`);
      }
    } else if (state.activeAlerts.length > 0) {
      const criticalAlert = state.activeAlerts.find((a) => a.severity === "critical");
      if (criticalAlert) {
        suggestions.push(`Recommend action for ${criticalAlert.balloon_id}`);
        suggestions.push(`Check wind at lower altitude for ${criticalAlert.balloon_id}`);
      } else {
        suggestions.push("Show all active alerts");
        suggestions.push("Recommend landing site for alerts");
      }
    } else if (state.fleetData.length > 0) {
      suggestions.push("Plan a flight for tomorrow morning");
      suggestions.push("Show weather forecast for Loire Valley");
      suggestions.push("Check restricted zones");
    } else {
      // Default suggestions when no context
      suggestions.push("Where are our balloons?");
      suggestions.push("Plan a flight for tomorrow");
      suggestions.push("Show the ontology");
      suggestions.push("What's the weather like?");
    }

    setSuggestions(suggestions);
  }, [state.selectedBalloonId, state.activeAlerts, state.fleetData, setSuggestions]);
}
