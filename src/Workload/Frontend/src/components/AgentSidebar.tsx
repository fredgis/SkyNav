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
        flexShrink: 0,
      }}>
        SkyNav Agent 🎈
      </div>
      <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
        {/* CopilotKit CSS has height:100% COMMENTED OUT — only override that.
            Do NOT add overflow:hidden — it breaks textarea focus in Fabric iframe. */}
        <style>{`
          .copilotKitChat { height: 100% !important; }
          .copilotKitChat .copilotKitInputContainer { flex-shrink: 0 !important; }
        `}</style>
        <CopilotChat
          labels={{
            initial: "Welcome to SkyNav! Ask me about your balloon fleet, weather conditions, or flight planning.",
          }}
        />
      </div>
    </div>
  );
}
