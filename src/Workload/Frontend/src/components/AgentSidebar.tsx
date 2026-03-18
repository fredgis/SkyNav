import type { ReactNode } from "react";
import { CopilotSidebar } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

/**
 * Agent sidebar — wraps CopilotSidebar which renders as an overlay panel.
 * This approach matches the working foot-agui-sample pattern.
 */
export function AgentSidebar({ children }: { children?: ReactNode }) {
  return (
    <CopilotSidebar
      defaultOpen={true}
      clickOutsideToClose={false}
      labels={{
        title: "SkyNav Agent 🎈",
        initial: "Welcome to SkyNav! Ask me about your balloon fleet, weather conditions, or flight planning.",
      }}
    >
      {children}
    </CopilotSidebar>
  );
}
