import { Marker, Tooltip } from "react-leaflet";
import L from "leaflet";
import type { BalloonTelemetry } from "@/lib/types";
import { getBalloonIcon } from "./BalloonIcon";

interface BalloonMarkerProps {
  balloon: BalloonTelemetry;
  isSelected: boolean;
  onClick: () => void;
}

export function BalloonMarker({ balloon, isSelected, onClick }: BalloonMarkerProps) {
  const iconHtml = getBalloonIcon(
    balloon.flight_phase,
    false, // Alert state managed elsewhere
    balloon.heading_deg
  );

  const icon = L.divIcon({
    html: iconHtml,
    // Keep leaflet-div-icon for Leaflet's internal hit-testing
    className: `leaflet-div-icon balloon-marker ${isSelected ? "balloon-marker--selected" : ""}`,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
  });

  return (
    <Marker
      position={[balloon.latitude, balloon.longitude]}
      icon={icon}
      eventHandlers={{ click: onClick }}
      interactive={true}
    >
      <Tooltip direction="top" offset={[0, -40]} opacity={0.9}>
        <div style={{ textAlign: "center", minWidth: "120px" }}>
          <strong>{balloon.balloon_id}</strong>
          <br />
          <span style={{ fontSize: "0.9em", color: "#6B7280" }}>
            {(balloon.altitude_m ?? 0).toFixed(0)}m • {(balloon.speed_kmh ?? 0).toFixed(1)} km/h
          </span>
          <br />
          <span style={{ fontSize: "0.85em", color: "#9CA3AF" }}>
            {balloon.flight_phase}
          </span>
        </div>
      </Tooltip>
    </Marker>
  );
}
