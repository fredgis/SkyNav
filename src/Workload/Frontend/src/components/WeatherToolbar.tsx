import { Button } from "@fluentui/react-components";
import type { WeatherLayerState } from "@/lib/types";
import "./WeatherToolbar.css";

interface WeatherToolbarProps {
  layers: WeatherLayerState;
  onToggle: (layer: keyof WeatherLayerState) => void;
}

export function WeatherToolbar({ layers, onToggle }: WeatherToolbarProps) {
  const buttons: Array<{
    key: keyof WeatherLayerState;
    icon: string;
    label: string;
  }> = [
    { key: "radar", icon: "🌧️", label: "Radar" },
    { key: "wind", icon: "💨", label: "Wind" },
    { key: "temperature", icon: "🌡️", label: "Temp" },
    { key: "clouds", icon: "☁️", label: "Clouds" },
  ];

  return (
    <div className="weather-toolbar">
      {buttons.map(({ key, icon, label }) => (
        <Button
          key={key}
          appearance={layers[key] ? "primary" : "secondary"}
          onClick={() => onToggle(key)}
          className={`weather-toolbar__button ${layers[key] ? "weather-toolbar__button--active" : ""}`}
        >
          <span className="weather-toolbar__icon">{icon}</span>
          <span className="weather-toolbar__label">{label}</span>
        </Button>
      ))}
    </div>
  );
}
