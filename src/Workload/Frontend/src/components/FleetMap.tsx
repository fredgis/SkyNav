import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import type { BalloonTelemetry } from "@/lib/types";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "@/lib/types";
import { BalloonMarker } from "./BalloonMarker";
import { BalloonTrajectory } from "./BalloonTrajectory";
import "leaflet/dist/leaflet.css";

interface FleetMapProps {
  balloons: BalloonTelemetry[];
  selectedBalloonId: string | null;
  onBalloonClick: (id: string) => void;
  mapCenter?: { lat: number; lng: number };
  mapZoom?: number;
  trajectory?: BalloonTelemetry[];
}

/** Guard: returns true only when both lat and lng are finite numbers */
function isValidCoord(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng);
}

/** Map control component for programmatic pan/zoom */
function MapController({
  selectedBalloonId,
  balloons,
  mapCenter,
  mapZoom,
  trajectory,
}: {
  selectedBalloonId: string | null;
  balloons: BalloonTelemetry[];
  mapCenter?: { lat: number; lng: number };
  mapZoom?: number;
  trajectory?: BalloonTelemetry[];
}) {
  const map = useMap();
  const lastViewKeyRef = useRef<string | null>(null);

  const selectedBalloon = useMemo(
    () => balloons.find((balloon) => balloon.balloon_id === selectedBalloonId) ?? null,
    [balloons, selectedBalloonId],
  );

  const trajectoryPoints = useMemo(
    () => (trajectory ?? []).filter((point) => isValidCoord(point.latitude, point.longitude)),
    [trajectory],
  );

  useEffect(() => {
    // Small delay to let the iframe/container settle its dimensions.
    // Without this, Leaflet's internal center can be NaN in Fabric iframes.
    const timer = setTimeout(() => {
      try {
        if (selectedBalloonId && trajectoryPoints.length > 1) {
          const startPoint = trajectoryPoints[0]!;
          const endPoint = trajectoryPoints[trajectoryPoints.length - 1]!;
          const nextViewKey = [
            "trajectory",
            selectedBalloonId,
            trajectoryPoints.length,
            startPoint.latitude.toFixed(5),
            startPoint.longitude.toFixed(5),
            endPoint.latitude.toFixed(5),
            endPoint.longitude.toFixed(5),
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          map.fitBounds([
            [startPoint.latitude, startPoint.longitude],
            [endPoint.latitude, endPoint.longitude],
          ], {
            paddingTopLeft: [40, 40],
            paddingBottomRight: [440, 40],
            maxZoom: 17,
            animate: false,
          });
        } else if (selectedBalloonId && selectedBalloon && isValidCoord(selectedBalloon.latitude, selectedBalloon.longitude)) {
          const nextViewKey = [
            "balloon",
            selectedBalloonId,
            selectedBalloon.latitude.toFixed(5),
            selectedBalloon.longitude.toFixed(5),
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          map.setView([selectedBalloon.latitude, selectedBalloon.longitude], 14, { animate: false });
        } else if (mapCenter && isValidCoord(mapCenter.lat, mapCenter.lng)) {
          const nextViewKey = [
            "map",
            mapCenter.lat.toFixed(5),
            mapCenter.lng.toFixed(5),
            mapZoom || DEFAULT_MAP_ZOOM,
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          map.setView([mapCenter.lat, mapCenter.lng], mapZoom || DEFAULT_MAP_ZOOM, { animate: false });
        }
      } catch (err) {
        // Fallback: if flyTo fails (e.g. map not yet sized), use setView
        console.warn("[FleetMap] flyTo failed, using setView fallback:", err);
        try {
          const fallbackCenter: [number, number] = mapCenter && isValidCoord(mapCenter.lat, mapCenter.lng)
            ? [mapCenter.lat, mapCenter.lng]
            : [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng];
          map.setView(fallbackCenter, mapZoom || DEFAULT_MAP_ZOOM);
        } catch {
          // Last resort — do nothing, map stays at initial position
        }
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [selectedBalloon, selectedBalloonId, mapCenter, mapZoom, map, trajectoryPoints]);

  return null;
}

// Hardcoded fallback so we NEVER depend on an import for the initial center
const SAFE_CENTER_LAT = 47.41;
const SAFE_CENTER_LNG = 0.98;
const SAFE_ZOOM = 11;

/** Force Leaflet to recalculate container size (critical in iframes) */
function MapSizeInvalidator() {
  const map = useMap();
  useEffect(() => {
    // Leaflet needs the container to have real dimensions.
    // In Fabric iframes the container can start at 0×0.
    const t = setTimeout(() => {
      try { map.invalidateSize(); } catch { /* ignore */ }
    }, 200);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

export function FleetMap({
  balloons,
  selectedBalloonId,
  onBalloonClick,
  mapCenter,
  mapZoom,
  trajectory,
}: FleetMapProps) {
  // Use literal fallback values — never depend solely on imported constants
  const safeLat = (mapCenter && isValidCoord(mapCenter.lat, mapCenter.lng))
    ? mapCenter.lat
    : (DEFAULT_MAP_CENTER?.lat ?? SAFE_CENTER_LAT);
  const safeLng = (mapCenter && isValidCoord(mapCenter.lat, mapCenter.lng))
    ? mapCenter.lng
    : (DEFAULT_MAP_CENTER?.lng ?? SAFE_CENTER_LNG);
  const zoom = mapZoom || DEFAULT_MAP_ZOOM || SAFE_ZOOM;

  return (
    <>
      {/* Global marker styles — single style tag, not per-marker */}
      <style>{`
        .balloon-marker {
          background: transparent !important;
          border: none !important;
          cursor: pointer !important;
          pointer-events: auto !important;
          transition: transform 0.2s ease;
        }
        .balloon-marker * {
          pointer-events: auto !important;
          cursor: pointer !important;
        }
        .balloon-marker:hover {
          transform: scale(1.3);
          z-index: 1000 !important;
        }
        .balloon-marker--selected {
          transform: scale(1.4);
          filter: drop-shadow(0 0 8px #3B82F6);
          z-index: 999 !important;
        }
        /* Ensure leaflet icon wrappers don't eat events */
        .leaflet-marker-icon {
          pointer-events: auto !important;
          cursor: pointer !important;
        }
        /* Ensure tooltips don't block marker clicks */
        .leaflet-tooltip { pointer-events: none !important; }
        .leaflet-tooltip-pane { pointer-events: none !important; }
        .trajectory-balloon-marker {
          background: transparent !important;
          border: none !important;
        }
      `}</style>

      <MapContainer
        center={[safeLat, safeLng]}
        zoom={zoom}
        style={{ height: "100%", width: "100%" }}
        zoomControl={true}
      >
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), and the GIS User Community'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"
          maxZoom={20}
        />
        
        <MapSizeInvalidator />

        {/* Trajectory trail for selected balloon */}
        {trajectory && trajectory.length > 1 && (
          <BalloonTrajectory trajectory={trajectory} />
        )}

        <MapController
          selectedBalloonId={selectedBalloonId}
          balloons={balloons}
          mapCenter={mapCenter}
          mapZoom={mapZoom}
          trajectory={trajectory}
        />

        {balloons
          .filter((b) => isValidCoord(b.latitude, b.longitude))
          .map((balloon) => (
            <BalloonMarker
              key={balloon.balloon_id}
              balloon={balloon}
              isSelected={selectedBalloonId === balloon.balloon_id}
              onBalloonClick={onBalloonClick}
            />
          ))}
      </MapContainer>
    </>
  );
}
