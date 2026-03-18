import { useCallback, useEffect, useRef } from "react";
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
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;
  const boundMarkerRef = useRef<L.Marker | null>(null);

  // Callback ref — fires when the L.Marker instance is attached/detached
  const setMarkerRef = useCallback((marker: L.Marker | null) => {
    if (boundMarkerRef.current) {
      boundMarkerRef.current.off("click");
    }
    boundMarkerRef.current = marker;
    if (marker) {
      marker.on("click", () => {
        console.log("[BalloonMarker] Leaflet click:", balloon.balloon_id);
        onClickRef.current();
      });
    }
  }, [balloon.balloon_id]);

  // DOM-level onclick fallback — register a global handler called from the divIcon HTML
  useEffect(() => {
    const handlerName = `__skynav_click_${balloon.balloon_id.replace(/[^a-zA-Z0-9]/g, "_")}`;
    (window as any)[handlerName] = () => {
      console.log("[BalloonMarker] DOM click:", balloon.balloon_id);
      onClickRef.current();
    };
    return () => { delete (window as any)[handlerName]; };
  }, [balloon.balloon_id]);

  const handlerName = `__skynav_click_${balloon.balloon_id.replace(/[^a-zA-Z0-9]/g, "_")}`;
  const rawSvg = getBalloonIcon(balloon.flight_phase, false, balloon.heading_deg);

  // Wrap SVG in a clickable div with native DOM onclick (bypasses Leaflet event system)
  const iconHtml = `<div onclick="window.${handlerName} && window.${handlerName}()" style="cursor:pointer;pointer-events:auto">${rawSvg}</div>`;

  const icon = L.divIcon({
    html: iconHtml,
    className: `leaflet-div-icon balloon-marker ${isSelected ? "balloon-marker--selected" : ""}`,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
  });

  const phaseColor = FLIGHT_PHASE_COLORS[balloon.flight_phase] ?? "#6B7280";

  return (
    <Marker
      ref={setMarkerRef}
      position={[balloon.latitude, balloon.longitude]}
      icon={icon}
      eventHandlers={{ click: () => {
        console.log("[BalloonMarker] eventHandlers click:", balloon.balloon_id);
        onClickRef.current();
      }}}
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
