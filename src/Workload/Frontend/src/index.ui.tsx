import React from "react";
import { createRoot } from "react-dom/client";
import { workloadClient } from "@ms-fabric/workload-client";
import { WorkloadProvider } from "./context/WorkloadContext.js";
import { AppWithCopilot } from "./AppWithCopilot.js";

// Initialize Fabric SDK
workloadClient.initialize();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element not found");
}

const root = createRoot(rootElement);

root.render(
  <React.StrictMode>
    <WorkloadProvider>
      <AppWithCopilot />
    </WorkloadProvider>
  </React.StrictMode>
);
