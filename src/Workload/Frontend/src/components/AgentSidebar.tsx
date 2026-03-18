import { CopilotChat } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

/**
 * Agent chat panel — inline CopilotChat with minimal CSS fix.
 * The library's .copilotKitChat has height: 100% commented out;
 * we re-enable it so the chat fills its container.
 */
export function AgentSidebar() {
  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <style>{`
        .copilotKitChat {
          height: 100% !important;
          display: flex !important;
          flex-direction: column !important;
        }
      `}</style>
      <CopilotChat
        labels={{
          title: "SkyNav Agent 🎈",
          initial: "Welcome to SkyNav! Ask me about your balloon fleet, weather conditions, or flight planning.",
        }}
      />
    </div>
  );
}
