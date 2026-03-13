import { CopilotSidebar } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

export function AgentSidebar() {
  return (
    <CopilotSidebar
      labels={{
        title: "SkyNav Agent 🎈",
        initial: "Welcome to SkyNav! Ask me about your balloon fleet, weather conditions, or flight planning.",
      }}
      defaultOpen={true}
      clickOutsideToClose={false}
    />
  );
}
