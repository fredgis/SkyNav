import { Polyline, CircleMarker, Tooltip } from "react-leaflet";
import type { BalloonTelemetry, FlightPhase } from "@/lib/types";
import { FLIGHT_PHASE_COLORS } from "@/lib/types";

interface BalloonTrajectoryProps {
  trajectory: BalloonTelemetry[];
}

/** Resolve color for a flight phase with a safe fallback */
function phaseColor(phase: FlightPhase | undefined): string {
  if (!phase) return "#9CA3AF";
  return FLIGHT_PHASE_COLORS[phase] ?? "#9CA3AF";
}

/**
 * Renders the balloon trajectory as colored polyline segments.
 * Each segment between two consecutive points inherits the flight_phase
 * color of the END point (i.e. the phase at that moment).
 * Small circle markers are placed at each point for visual clarity.
 */
export function BalloonTrajectory({ trajectory }: BalloonTrajectoryProps) {
  if (trajectory.length < 2) return null;

  // Build segments: each segment = pair of consecutive valid points
  const segments: {
    positions: [number, number][];
    color: string;
    phase: string;
  }[] = [];

  for (let i = 1; i < trajectory.length; i++) {
    const prev = trajectory[i - 1]!;
    const curr = trajectory[i]!;

    // Skip invalid coordinates
    if (
      !Number.isFinite(prev.latitude) || !Number.isFinite(prev.longitude) ||
      !Number.isFinite(curr.latitude) || !Number.isFinite(curr.longitude)
    ) continue;

    segments.push({
      positions: [
        [prev.latitude, prev.longitude],
        [curr.latitude, curr.longitude],
      ],
      color: phaseColor(curr.flight_phase),
      phase: curr.flight_phase ?? "unknown",
    });
  }

  // Circle markers at each point (small dots showing individual readings)
  const dots = trajectory.filter(
    (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude),
  );

  return (
    <>
      {/* Colored polyline segments */}
      {segments.map((seg, i) => (
        <Polyline
          key={`seg-${i}`}
          positions={seg.positions}
          pathOptions={{
            color: seg.color,
            weight: 3,
            opacity: 0.8,
            // Fade older segments slightly
            dashArray: i < segments.length * 0.3 ? "4 6" : undefined,
          }}
        />
      ))}

      {/* Dot markers along the path */}
      {dots.map((point, i) => (
        <CircleMarker
          key={`dot-${i}`}
          center={[point.latitude, point.longitude]}
          radius={i === dots.length - 1 ? 5 : 2.5}
          pathOptions={{
            color: phaseColor(point.flight_phase),
            fillColor: phaseColor(point.flight_phase),
            fillOpacity: i === dots.length - 1 ? 1 : 0.6,
            weight: i === dots.length - 1 ? 2 : 1,
          }}
        >
          {/* Show tooltip only on every 10th dot + first + last to avoid clutter */}
          {(i === 0 || i === dots.length - 1 || i % 10 === 0) && (
            <Tooltip direction="top" offset={[0, -4]} opacity={0.9}>
              <div style={{ fontSize: "11px", lineHeight: 1.4 }}>
                <strong>#{i + 1}</strong> — {point.flight_phase}
                <br />
                {(point.altitude_m ?? 0).toFixed(0)}m
                {" · "}
                {(point.speed_kmh ?? 0).toFixed(1)} km/h
                <br />
                <span style={{ color: "#9CA3AF", fontSize: "10px" }}>
                  {point.timestamp ? new Date(point.timestamp).toLocaleTimeString() : "—"}
                </span>
              </div>
            </Tooltip>
          )}
        </CircleMarker>
      ))}
    </>
  );
}
