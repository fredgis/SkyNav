import { CopilotChat } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

export function AgentSidebar() {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", position: "relative" }}>
      <div style={{
        padding: "12px 16px",
        borderBottom: "1px solid #E5E7EB",
        fontWeight: 600,
        fontSize: "14px",
      }}>
        SkyNav Agent 🎈
      </div>
      <div style={{ flex: 1, overflow: "hidden" }}>
        <CopilotChat
          labels={{
            initial: "Welcome to SkyNav! Ask me about your balloon fleet, weather conditions, or flight planning.",
          }}
        />
      </div>
    </div>
  );
}
