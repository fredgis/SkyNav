import { Polyline } from "react-leaflet";
import type { LatLngExpression } from "leaflet";

interface FlightProjectionProps {
  from: { lat: number; lng: number };
  windDirection: number; // degrees
  windSpeed: number; // km/h
  descentRate: number; // m/s
}

/** Calculate projected landing position based on wind and descent */
function calculateProjection(
  from: { lat: number; lng: number },
  windDirection: number,
  windSpeed: number,
  descentRate: number
): LatLngExpression[] {
  // Simple linear projection for visualization
  // Assume current altitude 500m, descent rate gives time
  const timeMinutes = (500 / descentRate) / 60;
  const distanceKm = (windSpeed * timeMinutes) / 60;

  // Convert wind direction to radians (0° = North)
  const angleRad = ((windDirection - 90) * Math.PI) / 180;

  // Calculate offset (approximate, not geodesic)
  const latOffset = (distanceKm / 111) * Math.sin(angleRad);
  const lngOffset = (distanceKm / (111 * Math.cos((from.lat * Math.PI) / 180))) * Math.cos(angleRad);

  const projection = {
    lat: from.lat + latOffset,
    lng: from.lng + lngOffset,
  };

  return [
    [from.lat, from.lng],
    [projection.lat, projection.lng],
  ];
}

export function FlightProjection({
  from,
  windDirection,
  windSpeed,
  descentRate,
}: FlightProjectionProps) {
  const positions = calculateProjection(from, windDirection, windSpeed, descentRate);

  return (
    <>
      <style>{`
        .projection-line {
          stroke-dasharray: 8, 4;
        }
      `}</style>

      <Polyline
        positions={positions}
        color="#A78BFA"
        weight={2}
        opacity={0.6}
        className="projection-line"
        dashArray="8, 4"
      />
      
      {/* Arrowhead at the end */}
      <Polyline
        positions={[
          positions[1],
          [positions[1][0] - 0.002, positions[1][1] - 0.002],
        ]}
        color="#A78BFA"
        weight={2}
        opacity={0.6}
      />
      <Polyline
        positions={[
          positions[1],
          [positions[1][0] - 0.002, positions[1][1] + 0.002],
        ]}
        color="#A78BFA"
        weight={2}
        opacity={0.6}
      />
    </>
  );
}
