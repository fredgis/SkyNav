import { useEffect, useRef, useState, useCallback } from "react";
import type { BalloonTelemetry } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/api-config";
import { useWorkloadClient } from "@/context/WorkloadContext";
import { authHeaders, getFabricToken } from "@/lib/auth-helper";

const MAX_LOCAL_POINTS = 100;

/**
 * Fetches telemetry history for a given balloon.
 * Falls back to a locally accumulated buffer (from polling) when the API
 * is unavailable or returns empty data (common in Fabric iframe context).
 */
export function useBalloonTrajectory(balloonId: string | null) {
  const workloadClient = useWorkloadClient();
  const [trajectory, setTrajectory] = useState<BalloonTelemetry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Local ring buffer: accumulated from polled fleet data
  const localBufferRef = useRef<Map<string, BalloonTelemetry[]>>(new Map());

  // Push a telemetry snapshot into the local buffer for a given balloon
  const pushTelemetry = useCallback((balloons: BalloonTelemetry[]) => {
    for (const b of balloons) {
      if (!b.balloon_id || !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) continue;
      const buf = localBufferRef.current.get(b.balloon_id) ?? [];
      // Always add — even stationary balloons build up their buffer
      buf.push({ ...b });
      if (buf.length > MAX_LOCAL_POINTS) buf.shift();
      localBufferRef.current.set(b.balloon_id, buf);
    }
  }, []);

  useEffect(() => {
    setTrajectory([]);
    abortRef.current?.abort();

    if (!balloonId) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    abortRef.current = new AbortController();

    async function fetchTrajectory() {
      setIsLoading(true);
      const url = `${getApiBaseUrl()}/api/telemetry/balloon/${encodeURIComponent(balloonId!)}`;
      console.log("[useBalloonTrajectory] fetching:", url);
      try {
        const token = await getFabricToken(workloadClient);
        const res = await fetch(url, {
          headers: authHeaders(token),
          signal: abortRef.current!.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        const data = await res.json();
        const records: BalloonTelemetry[] = data.records ?? [];
        console.log(`[useBalloonTrajectory] got ${records.length} records for ${balloonId}`);
        if (!cancelled && records.length > 0) {
          // API returns newest first → reverse for chronological order
          setTrajectory(records.reverse());
          setIsLoading(false);
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          console.warn("[useBalloonTrajectory] API fetch failed, using local buffer:", err.message);
        }
      }

      // Fallback: use locally accumulated telemetry
      if (!cancelled) {
        const localData = localBufferRef.current.get(balloonId!) ?? [];
        console.log(`[useBalloonTrajectory] fallback to local buffer: ${localData.length} points for ${balloonId}`);
        setTrajectory([...localData]);
        setIsLoading(false);
      }
    }

    fetchTrajectory();

    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [balloonId, workloadClient]);

  return { trajectory, isLoading, pushTelemetry };
}
