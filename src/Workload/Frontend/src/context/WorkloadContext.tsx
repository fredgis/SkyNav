import React, { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { workloadClient } from "@ms-fabric/workload-client";

export interface WorkloadContextValue {
  workspaceId: string | null;
  itemId: string | null;
  capacityId: string | null;
  authToken: string | null;
  isEmbedded: boolean;
}

const WorkloadContext = createContext<WorkloadContextValue | undefined>(undefined);

interface WorkloadProviderProps {
  children: ReactNode;
}

export function WorkloadProvider({ children }: WorkloadProviderProps): JSX.Element {
  const [context, setContext] = useState<WorkloadContextValue>({
    workspaceId: null,
    itemId: null,
    capacityId: null,
    authToken: null,
    isEmbedded: window.parent !== window,
  });

  useEffect(() => {
    async function initializeContext(): Promise<void> {
      if (context.isEmbedded) {
        try {
          // Running inside Fabric iframe - get context from SDK
          const fabricContext = await workloadClient.getContext();
          const token = await workloadClient.auth.getAccessToken();

          setContext({
            workspaceId: fabricContext.workspaceId ?? null,
            itemId: fabricContext.itemId ?? null,
            capacityId: fabricContext.capacityId ?? null,
            authToken: token ?? null,
            isEmbedded: true,
          });
        } catch (error) {
          console.error("Failed to initialize Fabric context:", error);
        }
      } else {
        // Running standalone (local development) - use mock values
        setContext({
          workspaceId: "mock-workspace-id",
          itemId: "mock-item-id",
          capacityId: "mock-capacity-id",
          authToken: "mock-auth-token",
          isEmbedded: false,
        });
      }
    }

    initializeContext();
  }, [context.isEmbedded]);

  return <WorkloadContext.Provider value={context}>{children}</WorkloadContext.Provider>;
}

export function useWorkloadContext(): WorkloadContextValue {
  const context = useContext(WorkloadContext);
  if (!context) {
    throw new Error("useWorkloadContext must be used within a WorkloadProvider");
  }
  return context;
}
