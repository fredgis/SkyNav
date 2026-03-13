import { useWorkloadContext } from "../context/WorkloadContext.js";
import { workloadClient } from "@ms-fabric/workload-client";

export interface FabricContext {
  getAuthToken: () => Promise<string>;
  getWorkspaceId: () => string;
  isEmbeddedInFabric: () => boolean;
}

export function useFabricContext(): FabricContext {
  const { workspaceId, authToken, isEmbedded } = useWorkloadContext();

  const getAuthToken = async (): Promise<string> => {
    if (isEmbedded) {
      try {
        const token = await workloadClient.auth.getAccessToken();
        return token ?? "";
      } catch (error) {
        console.error("Failed to get Fabric auth token:", error);
        return "";
      }
    } else {
      // Standalone mode - use environment variable or mock token
      return import.meta.env.VITE_FABRIC_AUTH_TOKEN ?? authToken ?? "";
    }
  };

  const getWorkspaceId = (): string => {
    if (isEmbedded) {
      return workspaceId ?? "";
    } else {
      // Standalone mode - use environment variable or mock workspace ID
      return import.meta.env.VITE_WORKSPACE_ID ?? workspaceId ?? "";
    }
  };

  const isEmbeddedInFabric = (): boolean => {
    return isEmbedded;
  };

  return {
    getAuthToken,
    getWorkspaceId,
    isEmbeddedInFabric,
  };
}
