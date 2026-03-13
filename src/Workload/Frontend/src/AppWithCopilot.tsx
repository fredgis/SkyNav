import { CopilotKit } from "@copilotkit/react-core";
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import App from "./App";
import { AgentSidebar } from "./components/AgentSidebar";
import { useGenerativeUI } from "./components/GenerativeUI";
import { useChatSuggestions } from "./hooks/useChatSuggestions";

function CopilotIntegration() {
  // Register generative UI actions
  useGenerativeUI();
  
  // Set up chat suggestions
  useChatSuggestions();

  return (
    <div style={{ display: "flex", height: "100vh", width: "100vw" }}>
      {/* Main App - 70% */}
      <div style={{ flex: "0 0 70%", overflow: "hidden" }}>
        <App />
      </div>

      {/* Agent Sidebar - 30% */}
      <div
        style={{
          flex: "0 0 30%",
          borderLeft: "1px solid #E5E7EB",
          overflow: "hidden",
        }}
      >
        <AgentSidebar />
      </div>
    </div>
  );
}

export function AppWithCopilot() {
  const runtimeUrl = import.meta.env.VITE_COPILOT_RUNTIME_URL || "/api/copilotkit";

  return (
    <FluentProvider theme={webLightTheme}>
      <CopilotKit runtimeUrl={runtimeUrl}>
        <CopilotIntegration />
      </CopilotKit>
    </FluentProvider>
  );
}
