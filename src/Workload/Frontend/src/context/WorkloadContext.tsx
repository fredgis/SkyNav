import React, { createContext, useContext } from "react";
import { WorkloadClientAPI } from "@ms-fabric/workload-client";

interface WorkloadContextType {
  workloadClient: WorkloadClientAPI | null;
}

const WorkloadContext = createContext<WorkloadContextType>({
  workloadClient: null,
});

export const WorkloadProvider: React.FC<{
  workloadClient: WorkloadClientAPI;
  children: React.ReactNode;
}> = ({ workloadClient, children }) => {
  return (
    <WorkloadContext.Provider value={{ workloadClient }}>
      {children}
    </WorkloadContext.Provider>
  );
};

export const useWorkloadClient = (): WorkloadClientAPI | null => {
  const context = useContext(WorkloadContext);
  return context.workloadClient;
};

// Backward-compat alias
export const useWorkloadContext = useWorkloadClient;
