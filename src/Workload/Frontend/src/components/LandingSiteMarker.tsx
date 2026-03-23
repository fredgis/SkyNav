import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import type { LandingSiteRecommendation } from "@/lib/types";

interface LandingSiteMarkerProps {
  site: LandingSiteRecommendation;
  rank: "primary" | "secondary";
}

export function LandingSiteMarker({ site, rank }: LandingSiteMarkerProps) {
  const iconColor = rank === "primary" ? "#10B981" : "#F59E0B";
  const iconHtml = `
    <div style="position: relative; width: 24px; height: 24px;">
      <svg viewBox="0 0 24 24" width="24" height="24">
        <circle cx="12" cy="12" r="10" fill="${iconColor}" opacity="0.8" stroke="white" stroke-width="2"/>
        <path d="M 12 6 L 12 18 M 6 12 L 18 12" stroke="white" stroke-width="2"/>
      </svg>
      ${
        rank === "primary"
          ? '<div style="position: absolute; top: -8px; right: -8px; background: #10B981; color: white; border-radius: 50%; width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: bold;">1</div>'
          : ""
      }
    </div>
  `;

  const icon = L.divIcon({
    html: iconHtml,
    className: "landing-site-marker",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

  return (
    <Marker position={[site.lat, site.lon]} icon={icon}>
      <Popup>
        <div style={{ minWidth: "150px" }}>
          <strong>{site.name}</strong>
          <br />
          <span style={{ color: "#6B7280", fontSize: "0.9em" }}>
            {site.distance_km.toFixed(1)} km away
          </span>
          <br />
          <span style={{ color: "#9CA3AF", fontSize: "0.85em" }}>
            ETA: {site.eta_minutes} min
          </span>
          <br />
          <span
            style={{
              color: iconColor,
              fontWeight: "bold",
              fontSize: "0.85em",
            }}
          >
            {rank === "primary" ? "🎯 Primary" : "Alternative"}
          </span>
        </div>
      </Popup>
    </Marker>
  );
}
