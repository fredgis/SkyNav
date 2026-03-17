import { useEffect } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import type { BalloonTelemetry } from "@/lib/types";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "@/lib/types";
import { BalloonMarker } from "./BalloonMarker";
import "leaflet/dist/leaflet.css";

interface FleetMapProps {
  balloons: BalloonTelemetry[];
  selectedBalloonId: string | null;
  onBalloonClick: (id: string) => void;
  mapCenter?: { lat: number; lng: number };
  mapZoom?: number;
}

/** Map control component for programmatic pan/zoom */
function MapController({
  selectedBalloonId,
  balloons,
  mapCenter,
  mapZoom,
}: {
  selectedBalloonId: string | null;
  balloons: BalloonTelemetry[];
  mapCenter?: { lat: number; lng: number };
  mapZoom?: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (selectedBalloonId) {
      const balloon = balloons.find((b) => b.balloon_id === selectedBalloonId);
      if (balloon) {
        map.flyTo([balloon.latitude, balloon.longitude], 14, { duration: 1 });
      }
    } else if (mapCenter) {
      map.flyTo([mapCenter.lat, mapCenter.lng], mapZoom || DEFAULT_MAP_ZOOM, {
        duration: 1,
      });
    }
  }, [selectedBalloonId, balloons, mapCenter, mapZoom, map]);

  return null;
}

export function FleetMap({
  balloons,
  selectedBalloonId,
  onBalloonClick,
  mapCenter,
  mapZoom,
}: FleetMapProps) {
  const center = mapCenter || DEFAULT_MAP_CENTER;
  const zoom = mapZoom || DEFAULT_MAP_ZOOM;

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      style={{ height: "100%", width: "100%" }}
      zoomControl={true}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      
      <MapController
        selectedBalloonId={selectedBalloonId}
        balloons={balloons}
        mapCenter={mapCenter}
        mapZoom={mapZoom}
      />

      {balloons
        .filter((b) => typeof b.latitude === "number" && typeof b.longitude === "number" && isFinite(b.latitude) && isFinite(b.longitude))
        .map((balloon) => (
          <BalloonMarker
            key={balloon.balloon_id}
            balloon={balloon}
            isSelected={selectedBalloonId === balloon.balloon_id}
            onClick={() => onBalloonClick(balloon.balloon_id)}
          />
        ))}
    </MapContainer>
  );
}
