import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import type { WindVector } from "@/lib/types";

interface WindLayerProps {
  vectors: WindVector[];
  visible: boolean;
}

interface Particle {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

export function WindLayer({ vectors, visible }: WindLayerProps) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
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
      canvas.style.zIndex = "400";
      container.appendChild(canvas);
      canvasRef.current = canvas;
    }

    const resize = () => {
      if (!canvas) return;
      const size = map.getSize();
      canvas.width = size.x;
      canvas.height = size.y;
    };

    resize();
    map.on("resize", resize);
    map.on("move", resize);

    // Initialize particles
    const particleCount = 2000;
    if (particlesRef.current.length === 0) {
      for (let i = 0; i < particleCount; i++) {
        particlesRef.current.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          age: Math.random() * 100,
          maxAge: 100,
        });
      }
    }

    const getWindAtPoint = (x: number, y: number): { u: number; v: number; speed: number } | null => {
      const point = map.containerPointToLatLng([x, y]);
      
      // Find nearest wind vector (simple nearest neighbor)
      let nearest: WindVector | null = null;
      let minDist = Infinity;
      
      for (const vec of vectors) {
        const dist = Math.sqrt(
          Math.pow(vec.lat - point.lat, 2) + Math.pow(vec.lon - point.lng, 2)
        );
        if (dist < minDist) {
          minDist = dist;
          nearest = vec;
        }
      }

      return nearest ? { u: nearest.u, v: nearest.v, speed: nearest.speed_kmh } : null;
    };

    const getColorForSpeed = (speed: number): string => {
      if (speed < 10) return "rgba(34, 197, 94, 0.8)"; // green
      if (speed < 20) return "rgba(251, 191, 36, 0.8)"; // yellow
      return "rgba(239, 68, 68, 0.8)"; // red
    };

    const animate = () => {
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Fade previous frame
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Update and draw particles
      for (const particle of particlesRef.current) {
        const wind = getWindAtPoint(particle.x, particle.y);

        if (wind) {
          // Convert wind components from m/s to pixel movement
          // Scale factor for visualization (adjust for desired particle speed)
          const scale = 2.0;
          particle.x += wind.u * scale;
          particle.y -= wind.v * scale; // Negative because canvas y increases downward

          // Wrap around screen edges
          if (particle.x < 0) particle.x = canvas.width;
          if (particle.x > canvas.width) particle.x = 0;
          if (particle.y < 0) particle.y = canvas.height;
          if (particle.y > canvas.height) particle.y = 0;

          particle.age++;

          // Draw particle
          const alpha = 1 - (particle.age / particle.maxAge);
          if (alpha > 0) {
            ctx.fillStyle = getColorForSpeed(wind.speed);
            ctx.globalAlpha = alpha * 0.8;
            ctx.fillRect(particle.x, particle.y, 2, 2);
            ctx.globalAlpha = 1;
          }
        }

        // Reset aged particles
        if (particle.age >= particle.maxAge) {
          particle.x = Math.random() * canvas.width;
          particle.y = Math.random() * canvas.height;
          particle.age = 0;
        }
      }

      animationFrameRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      map.off("resize", resize);
      map.off("move", resize);
      if (canvas && canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
      canvasRef.current = null;
      // Clear stale particles so fresh ones are created when the layer is re-enabled
      particlesRef.current = [];
    };
  }, [map, vectors, visible]);

  return null;
}
