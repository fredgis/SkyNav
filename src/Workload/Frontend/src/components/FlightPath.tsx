import { Polyline } from "react-leaflet";
import type { LatLngExpression } from "leaflet";

interface FlightPathProps {
  positions: Array<{ lat: number; lng: number; altitude_m: number }>;
  color: string;
}

/** Calculate color gradient based on altitude (light=low, dark=high) */
function getAltitudeColor(altitude: number, maxAltitude: number): string {
  const ratio = Math.min(altitude / maxAltitude, 1);
  // Gradient from light blue to dark blue
  const lightness = 70 - ratio * 40; // 70% to 30%
  return `hsl(210, 80%, ${lightness}%)`;
}

export function FlightPath({ positions, color }: FlightPathProps) {
  if (positions.length < 2) return null;

  const latLngs: LatLngExpression[] = positions.map((p) => [p.lat, p.lng]);
  const maxAltitude = Math.max(...positions.map((p) => p.altitude_m));

  // Use gradient color if not explicitly provided
  const pathColor = color || getAltitudeColor(positions[0]!.altitude_m, maxAltitude);

  return (
    <>
      <style>{`
        @keyframes dash {
          to {
            stroke-dashoffset: 0;
          }
        }
        .flight-path-animated {
          stroke-dasharray: 10, 5;
          stroke-dashoffset: 15;
          animation: dash 1s linear infinite;
        }
      `}</style>

      <Polyline
        positions={latLngs}
        color={pathColor}
        weight={3}
        opacity={0.7}
        className="flight-path-animated"
      />
    </>
  );
}
