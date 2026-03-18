import { useMemo } from "react";
import { Marker, Polyline, Tooltip } from "react-leaflet";
import L from "leaflet";
import type { BalloonTelemetry } from "@/lib/types";
import { getBalloonIcon } from "./BalloonIcon";

interface BalloonTrajectoryProps {
  trajectory: BalloonTelemetry[];
}

const MAX_RENDERED_POINTS = 300;

export function BalloonTrajectory({ trajectory }: BalloonTrajectoryProps) {
  if (trajectory.length < 2) return null;

  const trajectoryPoints = trajectory.filter(
    (point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude),
  );

  if (trajectoryPoints.length < 2) return null;

  const startPoint = trajectoryPoints[0]!;
  const endPoint = trajectoryPoints[trajectoryPoints.length - 1]!;

  const renderedPoints = useMemo(() => {
    if (trajectoryPoints.length <= MAX_RENDERED_POINTS) {
      return trajectoryPoints;
    }

    const step = Math.ceil(trajectoryPoints.length / MAX_RENDERED_POINTS);
    const sampled = trajectoryPoints.filter((_, index) => index % step === 0);

    if (sampled[0] !== startPoint) {
      sampled.unshift(startPoint);
    }
    if (sampled[sampled.length - 1] !== endPoint) {
      sampled.push(endPoint);
    }

    return sampled;
  }, [endPoint, startPoint, trajectoryPoints]);

  const renderedPositions = renderedPoints.map((point) => [point.latitude, point.longitude] as [number, number]);

  const markerIcons = useMemo(() => {
    return [startPoint, endPoint].map((point, index) => {
      const isLatest = index === 1;
      const size = isLatest ? 28 : 22;
      const rawSvg = getBalloonIcon(point.flight_phase, false, point.heading_deg);
      return L.divIcon({
        html: `<div style="width:${size}px;height:${size}px;transform: translate(-50%, -100%); opacity:1">${rawSvg}</div>`,
        className: "trajectory-balloon-marker",
        iconSize: [size, size],
        iconAnchor: [size / 2, size],
      });
    });
  }, [endPoint, startPoint]);

  return (
    <>
      <Polyline
        positions={renderedPositions}
        pathOptions={{
          color: "#0F6CBD",
          weight: 5,
          opacity: 0.9,
          lineCap: "round",
          lineJoin: "round",
        }}
      />

      {[startPoint, endPoint].map((point, index) => (
        <Marker
          key={`traj-endpoint-marker-${index}`}
          position={[point.latitude, point.longitude]}
          icon={markerIcons[index]!}
          interactive={false}
          zIndexOffset={index === 1 ? 1400 : 1200}
        >
          <Tooltip direction="top" offset={[0, -10]} opacity={0.95}>
            <div style={{ fontSize: "11px", lineHeight: 1.4 }}>
              <strong>{index === 0 ? "Departure" : "Arrival"}</strong> — {point.flight_phase}
              <br />
              {(point.altitude_m ?? 0).toFixed(0)}m
              {" · "}
              {(point.speed_kmh ?? 0).toFixed(1)} km/h
            </div>
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}
