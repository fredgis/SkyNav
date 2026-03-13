import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

interface CloudCoverOverlayProps {
  visible: boolean;
  data: Array<{ lat: number; lon: number; cloud_pct: number }>;
}

export function CloudCoverOverlay({ visible, data }: CloudCoverOverlayProps) {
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
      canvas.style.zIndex = "460";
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

      // Get opacity based on cloud coverage percentage
      const getOpacityForClouds = (cloud_pct: number): number => {
        // 0% = invisible, 100% = 0.6 opacity
        return (cloud_pct / 100) * 0.6;
      };

      // Draw cloud coverage circles
      for (const point of data) {
        if (point.cloud_pct === 0) continue; // Skip clear areas

        const latLng = { lat: point.lat, lng: point.lon };
        const pixelPoint = map.latLngToContainerPoint(latLng);
        const opacity = getOpacityForClouds(point.cloud_pct);

        // Create radial gradient for smooth blending
        const gradient = ctx.createRadialGradient(
          pixelPoint.x,
          pixelPoint.y,
          0,
          pixelPoint.x,
          pixelPoint.y,
          60
        );

        gradient.addColorStop(0, `rgba(100, 100, 120, ${opacity})`);
        gradient.addColorStop(1, "rgba(100, 100, 120, 0)");

        ctx.fillStyle = gradient;
        ctx.fillRect(pixelPoint.x - 60, pixelPoint.y - 60, 120, 120);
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
