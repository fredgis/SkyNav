import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

interface TemperatureHeatmapProps {
  visible: boolean;
  data: Array<{ lat: number; lon: number; temp_c: number }>;
}

export function TemperatureHeatmap({ visible, data }: TemperatureHeatmapProps) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) {
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }
      }
      return;
    }

    const container = map.getContainer();
    let canvas = canvasRef.current;

    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.style.position = "absolute";
      canvas.style.top = "0";
      canvas.style.left = "0";
      canvas.style.pointerEvents = "none";
      canvas.style.zIndex = "450";
      container.appendChild(canvas);
      canvasRef.current = canvas;
    }

    const render = () => {
      if (!canvas) return;
      const size = map.getSize();
      canvas.width = size.x;
      canvas.height = size.y;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Get color for temperature
      const getColorForTemp = (temp: number): string => {
        if (temp < 5) return "rgba(59, 130, 246, 0.4)"; // blue
        if (temp < 10) return "rgba(34, 211, 238, 0.4)"; // cyan
        if (temp < 15) return "rgba(34, 197, 94, 0.4)"; // green
        if (temp < 20) return "rgba(251, 191, 36, 0.4)"; // yellow
        if (temp < 30) return "rgba(249, 115, 22, 0.4)"; // orange
        return "rgba(239, 68, 68, 0.4)"; // red
      };

      // Draw temperature circles
      for (const point of data) {
        const latLng = { lat: point.lat, lng: point.lon };
        const pixelPoint = map.latLngToContainerPoint(latLng);

        // Create radial gradient
        const gradient = ctx.createRadialGradient(
          pixelPoint.x,
          pixelPoint.y,
          0,
          pixelPoint.x,
          pixelPoint.y,
          50
        );

        const color = getColorForTemp(point.temp_c);
        gradient.addColorStop(0, color);
        gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

        ctx.fillStyle = gradient;
        ctx.fillRect(pixelPoint.x - 50, pixelPoint.y - 50, 100, 100);
      }
    };

    render();
    map.on("move", render);
    map.on("zoom", render);

    return () => {
      map.off("move", render);
      map.off("zoom", render);
      if (canvas && canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
      canvasRef.current = null;
    };
  }, [map, visible, data]);

  return null;
}
