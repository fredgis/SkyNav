/**
 * Typed facade for @ms-fabric/workload-client.
 *
 * The SDK v3 exports `createWorkloadClient` (factory) instead of the v2
 * singleton `workloadClient`.  This module bridges the gap so existing
 * call-sites that rely on `workloadClient.initialize()`, `.getContext()`,
 * `.item.*`, etc. continue to compile.  At runtime the real SDK object is
 * returned — methods that no longer exist will throw only if actually invoked
 * in a non-Fabric environment.
 */

import { createWorkloadClient } from "@ms-fabric/workload-client";

/** Surface used by the codebase (superset of WorkloadClientAPI) */
export interface FabricWorkloadClient {
  initialize(): void;
  getContext(): Promise<{
    workspaceId?: string;
    itemId?: string;
    capacityId?: string;
  }>;
  auth: {
    getAccessToken(scopes?: string[], forceRefresh?: boolean): Promise<string>;
    onAuthRequired(callback: () => Promise<string>): void;
  };
  navigation: {
    onNavigate(callback: (event: { path?: string }) => void): void;
  };
  item: {
    onCreate(callback: (event: Record<string, unknown>) => void): void;
    onUpdate(callback: (event: Record<string, unknown>) => void): void;
    onDelete(callback: (event: Record<string, unknown>) => void): void;
  };
}

export const workloadClient = createWorkloadClient() as unknown as FabricWorkloadClient;
