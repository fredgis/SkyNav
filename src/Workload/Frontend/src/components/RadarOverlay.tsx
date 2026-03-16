import { useEffect, useState } from "react";
import { TileLayer } from "react-leaflet";

interface RadarOverlayProps {
  visible: boolean;
  opacity: number;
}

interface RadarFrame {
  time: number;
  path: string;
}

export function RadarOverlay({ visible, opacity }: RadarOverlayProps) {
  const [currentFrame, setCurrentFrame] = useState<string | null>(null);
  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [, setFrameIndex] = useState(0);

  // Fetch available radar timestamps on mount
  useEffect(() => {
    const fetchRadarData = async () => {
      try {
        const response = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        const data = await response.json();
        
        if (data.radar && data.radar.past) {
          const radarFrames: RadarFrame[] = data.radar.past
            .slice(-6) // Last 6 frames (1 hour)
            .map((frame: { time: number; path: string }) => ({
              time: frame.time,
              path: frame.path,
            }));
          
          setFrames(radarFrames);
          if (radarFrames.length > 0) {
            setCurrentFrame(radarFrames[0]?.path ?? null);
          }
        }
      } catch (error) {
        console.error("Failed to fetch radar data:", error);
      }
    };

    if (visible) {
      fetchRadarData();
    }
  }, [visible]);

  // Animate through frames
  useEffect(() => {
    if (!visible || frames.length === 0) {
      return;
    }

    const interval = setInterval(() => {
      setFrameIndex((prev) => {
        const next = (prev + 1) % frames.length;
        setCurrentFrame(frames[next]?.path ?? null);
        return next;
      });
    }, 500);

    return () => clearInterval(interval);
  }, [visible, frames]);

  if (!visible || !currentFrame) {
    return null;
  }

  const tileUrl = `https://tilecache.rainviewer.com${currentFrame}/256/{z}/{x}/{y}/2/1_1.png`;

  return (
    <TileLayer
      url={tileUrl}
      opacity={opacity}
      zIndex={500}
    />
  );
}
