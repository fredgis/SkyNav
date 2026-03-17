import { useEffect, useRef, useState } from "react";
import type { BalloonTelemetry } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/api-config";

/**
 * Fetches the last 100 telemetry records for a given balloon.
 * Returns them in chronological order (oldest → newest) so Polyline
 * segments draw the path from start to current position.
 */
export function useBalloonTrajectory(balloonId: string | null) {
  const [trajectory, setTrajectory] = useState<BalloonTelemetry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Clear when no balloon is selected
    if (!balloonId) {
      setTrajectory([]);
      return;
    }

    let cancelled = false;
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    async function fetchTrajectory() {
      setIsLoading(true);
      const url = `${getApiBaseUrl()}/api/telemetry/balloon/${encodeURIComponent(balloonId!)}`;
      console.log("[useBalloonTrajectory] fetching:", url);
      try {
        const res = await fetch(url, { signal: abortRef.current!.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        const data = await res.json();
        const records: BalloonTelemetry[] = data.records ?? [];
        console.log(`[useBalloonTrajectory] got ${records.length} records for ${balloonId}`);
        // API returns newest first → reverse for chronological order
        if (!cancelled) setTrajectory(records.reverse());
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          console.warn("[useBalloonTrajectory] fetch failed:", err);
          if (!cancelled) setTrajectory([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchTrajectory();

    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [balloonId]);

  return { trajectory, isLoading };
}
