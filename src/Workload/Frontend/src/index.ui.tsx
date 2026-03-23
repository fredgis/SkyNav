import { createBrowserHistory } from "history";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { createWorkloadClient, InitParams } from "@ms-fabric/workload-client";
import { CopilotKit } from "@copilotkit/react-core";
import { WorkloadProvider } from "./context/WorkloadContext";
import App from "./App";
import { AgentSidebar } from "./components/AgentSidebar";
import { FleetStateProvider } from "./hooks/useFleetState";
import { useWorkloadClient } from "./context/WorkloadContext";
import { authHeaders, getFabricToken } from "./lib/auth-helper";

function CopilotContent() {
  return (
    <div style={{ display: "flex", height: "100vh", width: "100vw" }}>
      {/* Map area — takes remaining space */}
      <div style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
        <App />
      </div>
      {/* Agent chat panel — fixed width on the right */}
      <div style={{ width: "380px", flexShrink: 0, borderLeft: "1px solid #E5E7EB", height: "100vh", overflow: "hidden" }}>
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

function CopilotBootstrap() {
  const workloadClient = useWorkloadClient();
  const [headers, setHeaders] = useState<Record<string, string>>({
    "Content-Type": "application/json",
  });

  const runtimeUrl =
    import.meta.env.VITE_COPILOT_RUNTIME_URL ||
    (import.meta.env.VITE_API_URL
      ? import.meta.env.VITE_API_URL + "/api/copilotkit"
      : "/api/copilotkit");

  useEffect(() => {
    let cancelled = false;

    async function hydrateHeaders() {
      const token = await getFabricToken(workloadClient);
      if (!cancelled) {
        setHeaders(authHeaders(token));
      }
    }

    void hydrateHeaders();

    return () => {
      cancelled = true;
    };
  }, [workloadClient]);

  return (
    <CopilotKit runtimeUrl={runtimeUrl} headers={headers}>
      <CopilotIntegration />
    </CopilotKit>
  );
}

export async function initialize(params: InitParams) {
  try {
    console.log("🚀 SkyNav UI initialization started with params:", params);

    const workloadClient = createWorkloadClient();
    console.log("✅ WorkloadClient created successfully");

    const history = createBrowserHistory();
    console.log("✅ Browser history created");

    // Handle navigation events from Fabric
    workloadClient.navigation.onNavigate((route) => {
      console.log("🧭 Navigation event:", route);
      history.replace(route.targetUrl);
    });
    console.log("✅ Navigation handler registered");

    // Handle tab actions from Fabric
    workloadClient.action.onAction(async function ({ action, data }) {
      console.log(`🎯 UI Action received: ${action}`, data);
      switch (action) {
        case "item.tab.onInit":
          return { title: "SkyNav Dashboard" };
        case "item.tab.canDeactivate":
          return { canDeactivate: true };
        case "item.tab.onDeactivate":
          return {};
        case "item.tab.canDestroy":
          return { canDestroy: true };
        case "item.tab.onDestroy":
          return {};
        case "item.tab.onDelete":
          return {};
        default:
          console.warn("Unknown UI action:", action);
          return {};
      }
    });
    console.log("✅ Action handler registered");

    const rootElement = document.getElementById("root");
    if (!rootElement) {
      console.error("❌ Root element not found!");
      document.body.innerHTML =
        '<div style="padding: 20px; color: red;">❌ Error: Root element not found</div>';
      return;
    }

    console.log("✅ Copilot bootstrap configured");

    const root = createRoot(rootElement);
    console.log("✅ React root created");

    root.render(
      <FluentProvider theme={webLightTheme}>
        <WorkloadProvider workloadClient={workloadClient}>
          <CopilotBootstrap />
        </WorkloadProvider>
      </FluentProvider>
    );
    console.log("✅ SkyNav App rendered successfully");
  } catch (error: any) {
    console.error("❌ SkyNav initialize() error:", error);
    const rootElement = document.getElementById("root");
    if (rootElement) {
      rootElement.innerHTML = `
        <div style="padding: 20px; color: red; font-family: monospace;">
          <h2>❌ SkyNav Initialization Error</h2>
          <p>${error.message}</p>
          <pre>${error.stack}</pre>
        </div>
      `;
    }
  }
}
