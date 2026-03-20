import { useEffect, useReducer, useRef } from "react";
import type { BalloonTelemetry } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/api-config";
import { useWorkloadClient } from "@/context/WorkloadContext";
import { authHeaders, getFabricToken } from "@/lib/auth-helper";

interface TelemetryState {
  balloons: BalloonTelemetry[];
  lastUpdate: Date | null;
  isConnected: boolean;
}

type TelemetryAction =
  | { type: "UPDATE"; payload: BalloonTelemetry[] }
  | { type: "ERROR" };

function telemetryReducer(
  state: TelemetryState,
  action: TelemetryAction
): TelemetryState {
  switch (action.type) {
    case "UPDATE":
      return {
        balloons: action.payload,
        lastUpdate: new Date(),
        isConnected: true,
      };
    case "ERROR":
      return {
        ...state,
        isConnected: false,
      };
    default:
      return state;
  }
}

const BASE_DELAY_MS = 5000;  // 5 seconds
const MAX_DELAY_MS = 60000;  // 1 minute cap

export function useTelemetry(enabled = true) {
  const workloadClient = useWorkloadClient();
  const [state, dispatch] = useReducer(telemetryReducer, {
    balloons: [],
    lastUpdate: null,
    isConnected: false,
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const retryDelayRef = useRef<number>(BASE_DELAY_MS);
  const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    const cleanupPendingWork = () => {
      if (timeoutIdRef.current != null) {
        clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };

    if (!enabled) {
      cleanupPendingWork();
      retryDelayRef.current = BASE_DELAY_MS;
      return () => {
        cancelled = true;
        cleanupPendingWork();
      };
    }

    async function fetchTelemetry() {
      // Cancel previous request if still pending
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();

      try {
        const token = await getFabricToken(workloadClient);
        const response = await fetch(`${getApiBaseUrl()}/api/telemetry/fleet`, {
          headers: authHeaders(token),
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        dispatch({ type: "UPDATE", payload: data.records || data.balloons || [] });

        // Success — reset backoff to base delay
        retryDelayRef.current = BASE_DELAY_MS;
      } catch (error) {
        // Ignore abort errors (expected on cleanup)
        if (error instanceof Error && error.name !== "AbortError") {
          console.error("Failed to fetch telemetry:", error);
          dispatch({ type: "ERROR" });

          // Exponential backoff — double delay, cap at MAX_DELAY_MS
          retryDelayRef.current = Math.min(retryDelayRef.current * 2, MAX_DELAY_MS);
        }
      }

      // Schedule next poll with the current (possibly backed-off) delay
      if (!cancelled) {
        timeoutIdRef.current = setTimeout(fetchTelemetry, retryDelayRef.current);
      }
    }

    // Initial fetch — when polling is re-enabled we fetch immediately,
    // then continue on the normal 5s cadence.
    void fetchTelemetry();

    // Cleanup
    return () => {
      cancelled = true;
      cleanupPendingWork();
    };
  }, [enabled, workloadClient]);

  return state;
}
