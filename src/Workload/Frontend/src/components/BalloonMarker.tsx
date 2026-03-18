import { useEffect, useRef } from "react";
import { Marker, Tooltip } from "react-leaflet";
import L from "leaflet";
import type { BalloonTelemetry } from "@/lib/types";
import { FLIGHT_PHASE_COLORS } from "@/lib/types";
import { getBalloonIcon } from "./BalloonIcon";

interface BalloonMarkerProps {
  balloon: BalloonTelemetry;
  isSelected: boolean;
  onClick: () => void;
}

export function BalloonMarker({ balloon, isSelected, onClick }: BalloonMarkerProps) {
  const markerRef = useRef<L.Marker>(null);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  const iconHtml = getBalloonIcon(
    balloon.flight_phase,
    false,
    balloon.heading_deg
  );

  const icon = L.divIcon({
    html: iconHtml,
    className: `leaflet-div-icon balloon-marker ${isSelected ? "balloon-marker--selected" : ""}`,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
  });

  // Bind click directly via Leaflet API (more reliable than react-leaflet eventHandlers in iframes)
  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const handler = () => {
      console.log("[BalloonMarker] Leaflet click fired:", balloon.balloon_id);
      onClickRef.current();
    };
    marker.on("click", handler);
    return () => { marker.off("click", handler); };
  }, [balloon.balloon_id]);

  const phaseColor = FLIGHT_PHASE_COLORS[balloon.flight_phase] ?? "#6B7280";

  return (
    <Marker
      ref={markerRef}
      position={[balloon.latitude, balloon.longitude]}
      icon={icon}
    >
      <Tooltip direction="top" offset={[0, -40]} opacity={0.95}>
        <div style={{ minWidth: "200px", fontSize: "12px", lineHeight: 1.5 }}>
          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <strong style={{ fontSize: "14px" }}>{balloon.balloon_id}</strong>
            <span style={{
              background: phaseColor,
              color: "white",
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: "10px",
              fontWeight: 600,
              textTransform: "uppercase",
            }}>
              {balloon.flight_phase}
            </span>
          </div>

          {/* Pilot */}
          <div style={{ color: "#374151", marginBottom: 4 }}>
            👨‍✈️ {balloon.pilot_name ?? "Unknown"} · 👥 {balloon.passenger_count ?? 0} pax
          </div>

          {/* Grid of telemetry values */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 12px", color: "#4B5563" }}>
            <span>🏔️ {(balloon.altitude_m ?? 0).toFixed(0)} m</span>
            <span>💨 {(balloon.speed_kmh ?? 0).toFixed(1)} km/h</span>
            <span>🌬️ Wind {(balloon.wind_speed_kmh ?? 0).toFixed(0)} km/h</span>
            <span>🧭 {(balloon.wind_direction_deg ?? 0).toFixed(0)}°</span>
            <span>🌡️ {(balloon.temperature_c ?? 0).toFixed(1)} °C</span>
            <span>⛽ {(balloon.propane_level_pct ?? 0).toFixed(0)}%</span>
            <span>🔋 {(balloon.battery_pct ?? 0).toFixed(0)}%</span>
            <span>📡 {(balloon.heading_deg ?? 0).toFixed(0)}° hdg</span>
          </div>
        </div>
      </Tooltip>
    </Marker>
  );
}
