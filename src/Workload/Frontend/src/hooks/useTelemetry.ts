import { useEffect, useReducer, useRef } from "react";
import type { BalloonTelemetry } from "@/lib/types";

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

const POLL_INTERVAL = 5000; // 5 seconds

export function useTelemetry() {
  const [state, dispatch] = useReducer(telemetryReducer, {
    balloons: [],
    lastUpdate: null,
    isConnected: false,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let intervalId: NodeJS.Timeout;

    async function fetchTelemetry() {
      // Cancel previous request if still pending
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();

      try {
        const response = await fetch("/api/telemetry/fleet", {
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        dispatch({ type: "UPDATE", payload: data.balloons || [] });
      } catch (error) {
        // Ignore abort errors (expected on cleanup)
        if (error instanceof Error && error.name !== "AbortError") {
          console.error("Failed to fetch telemetry:", error);
          dispatch({ type: "ERROR" });
        }
      }
    }

    // Initial fetch
    fetchTelemetry();

    // Set up polling
    intervalId = setInterval(fetchTelemetry, POLL_INTERVAL);

    // Cleanup
    return () => {
      clearInterval(intervalId);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return state;
}
