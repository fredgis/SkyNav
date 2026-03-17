import { useWorkloadClient } from "../context/WorkloadContext";

export interface FabricContext {
  getAuthToken: () => Promise<string>;
  getWorkspaceId: () => string;
  isEmbeddedInFabric: () => boolean;
}

export function useFabricContext(): FabricContext {
  const workloadClient = useWorkloadClient();
  const isEmbedded = window.parent !== window;

  const getAuthToken = async (): Promise<string> => {
    if (isEmbedded && workloadClient) {
      try {
        const result = await workloadClient.auth.acquireAccessToken({
          additionalScopesToConsent: [],
        });
        return result?.token ?? "";
      } catch (error) {
        console.error("Failed to get Fabric auth token:", error);
        return "";
      }
    }
    return import.meta.env.VITE_FABRIC_AUTH_TOKEN ?? "";
  };

  const getWorkspaceId = (): string => {
    return import.meta.env.VITE_WORKSPACE_ID ?? "";
  };

  const isEmbeddedInFabric = (): boolean => isEmbedded;

  return { getAuthToken, getWorkspaceId, isEmbeddedInFabric };
}
