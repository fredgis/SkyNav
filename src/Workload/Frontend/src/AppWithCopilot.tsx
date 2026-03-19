import { CopilotKit } from "@copilotkit/react-core";
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import App from "./App";
import { AgentSidebar } from "./components/AgentSidebar";
import { useGenerativeUI } from "./components/GenerativeUI";
import { FleetStateProvider } from "./hooks/useFleetState";
import { useChatSuggestions } from "./hooks/useChatSuggestions";
import { authHeaders } from "./lib/auth-helper";

function CopilotContent() {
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
      <div style={{ flex: "0 0 30%", borderLeft: "1px solid #E5E7EB", height: "100vh", overflow: "hidden" }}>
        <AgentSidebar />
      </div>
    </div>
  );
}

function CopilotIntegration() {
  return (
    <FleetStateProvider>
      <CopilotContent />
    </FleetStateProvider>
  );
}

export function AppWithCopilot() {
  const runtimeUrl = import.meta.env.VITE_COPILOT_RUNTIME_URL || "/api/copilotkit";
  const headers = authHeaders(import.meta.env.VITE_FABRIC_AUTH_TOKEN);

  return (
    <FluentProvider theme={webLightTheme}>
      <CopilotKit runtimeUrl={runtimeUrl} headers={headers}>
        <CopilotIntegration />
      </CopilotKit>
    </FluentProvider>
  );
}
