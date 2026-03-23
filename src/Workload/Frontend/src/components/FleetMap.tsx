import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import type { BalloonTelemetry } from "@/lib/types";
import type { MapCommand } from "@/hooks/useFleetState";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "@/lib/types";
import { BalloonMarker } from "./BalloonMarker";
import { BalloonTrajectory } from "./BalloonTrajectory";
import "leaflet/dist/leaflet.css";

interface FleetMapProps {
  balloons: BalloonTelemetry[];
  selectedBalloonId: string | null;
  selectionVersion?: number;
  mapCommand?: MapCommand | null;
  onBalloonClick: (id: string) => void;
  mapCenter?: { lat: number; lng: number };
  mapZoom?: number;
  trajectory?: BalloonTelemetry[];
}

/** Guard: returns true only when both lat and lng are finite numbers */
function isValidCoord(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng);
}

function hasDistinctTrajectoryArea(points: BalloonTelemetry[]): boolean {
  if (points.length < 2) return false;

  const first = points[0];
  return points.some(
    (point) =>
      point.latitude !== first?.latitude || point.longitude !== first?.longitude,
  );
}

function applyPointView(
  map: ReturnType<typeof useMap>,
  center: [number, number],
  zoom: number,
) {
  map.stop();
  map.setView(center, zoom, { animate: false });
}

/** Map control component for programmatic pan/zoom */
function MapController({
  selectedBalloonId,
  selectionVersion,
  mapCommand,
  balloons,
  mapCenter,
  mapZoom,
  trajectory,
}: {
  selectedBalloonId: string | null;
  selectionVersion?: number;
  mapCommand?: MapCommand | null;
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
        map.invalidateSize(false);

        if (mapCommand?.kind === "balloon" && selectedBalloon && trajectoryPoints.length > 1 && hasDistinctTrajectoryArea(trajectoryPoints)) {
          const latitudes = trajectoryPoints.map((point) => point.latitude);
          const longitudes = trajectoryPoints.map((point) => point.longitude);
          const nextViewKey = [
            "trajectory",
            mapCommand.balloonId ?? selectedBalloonId,
            mapCommand.version,
            trajectoryPoints.length,
            Math.min(...latitudes).toFixed(5),
            Math.min(...longitudes).toFixed(5),
            Math.max(...latitudes).toFixed(5),
            Math.max(...longitudes).toFixed(5),
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          map.stop();
          map.fitBounds(
            trajectoryPoints.map((point) => [point.latitude, point.longitude] as [number, number]),
            {
              paddingTopLeft: [40, 40],
              paddingBottomRight: [440, 40],
              maxZoom: 17,
              animate: false,
            },
          );
        } else if (mapCommand?.kind === "balloon" && selectedBalloon && isValidCoord(selectedBalloon.latitude, selectedBalloon.longitude)) {
          const nextViewKey = [
            "balloon",
            mapCommand.balloonId ?? selectedBalloonId,
            mapCommand.version,
            selectedBalloon.latitude.toFixed(5),
            selectedBalloon.longitude.toFixed(5),
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          applyPointView(map, [selectedBalloon.latitude, selectedBalloon.longitude], 15);
        } else if (mapCommand?.kind === "focus" && mapCommand.center && isValidCoord(mapCommand.center.lat, mapCommand.center.lng)) {
          const nextViewKey = [
            "focus",
            mapCommand.version,
            mapCommand.center.lat.toFixed(5),
            mapCommand.center.lng.toFixed(5),
            mapCommand.zoom || DEFAULT_MAP_ZOOM,
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          applyPointView(map, [mapCommand.center.lat, mapCommand.center.lng], mapCommand.zoom || DEFAULT_MAP_ZOOM);
        } else if (mapCommand?.kind === "fleet" && mapCommand.center && isValidCoord(mapCommand.center.lat, mapCommand.center.lng)) {
          const nextViewKey = [
            "fleet",
            mapCommand.version,
            mapCommand.center.lat.toFixed(5),
            mapCommand.center.lng.toFixed(5),
            mapCommand.zoom || DEFAULT_MAP_ZOOM,
          ].join(":");

          if (lastViewKeyRef.current === nextViewKey) {
            return;
          }
          lastViewKeyRef.current = nextViewKey;

          applyPointView(map, [mapCommand.center.lat, mapCommand.center.lng], mapCommand.zoom || DEFAULT_MAP_ZOOM);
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

          applyPointView(map, [mapCenter.lat, mapCenter.lng], mapZoom || DEFAULT_MAP_ZOOM);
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
  }, [selectedBalloonId, selectionVersion, mapCommand, mapCenter, mapZoom, map, trajectoryPoints]);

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
  selectionVersion,
  mapCommand,
  onBalloonClick,
  mapCenter,
  mapZoom,
  trajectory,
}: FleetMapProps) {
  const selectedBalloon = useMemo(
    () => balloons.find((balloon) => balloon.balloon_id === selectedBalloonId) ?? null,
    [balloons, selectedBalloonId],
  );

  const commandCenter = (() => {
    if (mapCommand?.kind === "balloon" && selectedBalloon && isValidCoord(selectedBalloon.latitude, selectedBalloon.longitude)) {
      return { lat: selectedBalloon.latitude, lng: selectedBalloon.longitude };
    }

    if (mapCommand?.center && isValidCoord(mapCommand.center.lat, mapCommand.center.lng)) {
      return mapCommand.center;
    }

    if (mapCenter && isValidCoord(mapCenter.lat, mapCenter.lng)) {
      return mapCenter;
    }

    return null;
  })();

  // Use literal fallback values — never depend solely on imported constants
  const safeLat = commandCenter
    ? commandCenter.lat
    : (DEFAULT_MAP_CENTER?.lat ?? SAFE_CENTER_LAT);
  const safeLng = commandCenter
    ? commandCenter.lng
    : (DEFAULT_MAP_CENTER?.lng ?? SAFE_CENTER_LNG);
  const zoom = mapCommand?.kind === "balloon"
    ? 15
    : (mapCommand?.zoom || mapZoom || DEFAULT_MAP_ZOOM || SAFE_ZOOM);
  // Static key — NEVER recreate the MapContainer.
  // MapController handles all view changes via Leaflet API.
  const mapInstanceKey = "map-fleet";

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
        key={mapInstanceKey}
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
          <BalloonTrajectory
            trajectory={trajectory}
            hideLatestMarkerBalloonId={selectedBalloonId}
          />
        )}

        <MapController
          selectedBalloonId={selectedBalloonId}
          selectionVersion={selectionVersion}
          mapCommand={mapCommand}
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
