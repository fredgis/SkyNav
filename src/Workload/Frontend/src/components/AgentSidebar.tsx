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
      <div style={{ flex: 1, position: "relative", minHeight: 0, overflow: "hidden" }}>
        {/* CopilotKit CSS has height:100% COMMENTED OUT — must force full layout */}
        <style>{`
          .copilotKitChat {
            height: 100% !important;
            max-height: 100% !important;
            overflow: hidden !important;
          }
          .copilotKitChat .copilotKitMessages {
            flex: 1 1 0% !important;
            overflow-y: auto !important;
            min-height: 0 !important;
          }
          .copilotKitChat .copilotKitInputContainer {
            flex-shrink: 0 !important;
            position: relative !important;
            z-index: 10 !important;
          }
          .copilotKitChat .copilotKitInput {
            pointer-events: auto !important;
            z-index: 10 !important;
          }
          .copilotKitChat .copilotKitInput > textarea {
            pointer-events: auto !important;
            z-index: 10 !important;
            cursor: text !important;
          }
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
