import { Card } from "@fluentui/react-components";
import type { WeatherLayerState } from "@/lib/types";
import "./WeatherLegend.css";

interface WeatherLegendProps {
  layers: WeatherLayerState;
}

export function WeatherLegend({ layers }: WeatherLegendProps) {
  const hasActiveLayers = Object.values(layers).some((active) => active);

  if (!hasActiveLayers) {
    return null;
  }

  return (
    <Card className="weather-legend">
      <div className="weather-legend__title">Weather Layers</div>

      {layers.wind && (
        <div className="weather-legend__section">
          <div className="weather-legend__label">💨 Wind Speed</div>
          <div className="weather-legend__scale">
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(34, 197, 94)" }}
              />
              <span>&lt;10 km/h</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(251, 191, 36)" }}
              />
              <span>10-20 km/h</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(239, 68, 68)" }}
              />
              <span>&gt;20 km/h</span>
            </div>
          </div>
        </div>
      )}

      {layers.temperature && (
        <div className="weather-legend__section">
          <div className="weather-legend__label">🌡️ Temperature</div>
          <div className="weather-legend__scale">
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(59, 130, 246)" }}
              />
              <span>&lt;5°C</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(34, 197, 94)" }}
              />
              <span>10-15°C</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(251, 191, 36)" }}
              />
              <span>20°C</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgb(239, 68, 68)" }}
              />
              <span>&gt;30°C</span>
            </div>
          </div>
        </div>
      )}

      {layers.radar && (
        <div className="weather-legend__section">
          <div className="weather-legend__label">🌧️ Precipitation</div>
          <div className="weather-legend__scale">
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{
                  background:
                    "linear-gradient(to right, rgba(0,255,0,0.3), rgba(255,255,0,0.5), rgba(255,0,0,0.7))",
                }}
              />
              <span>Light → Heavy</span>
            </div>
          </div>
        </div>
      )}

      {layers.clouds && (
        <div className="weather-legend__section">
          <div className="weather-legend__label">☁️ Cloud Cover</div>
          <div className="weather-legend__scale">
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgba(100, 100, 120, 0.2)" }}
              />
              <span>Light</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgba(100, 100, 120, 0.4)" }}
              />
              <span>Moderate</span>
            </div>
            <div className="weather-legend__scale-item">
              <div
                className="weather-legend__color-box"
                style={{ backgroundColor: "rgba(100, 100, 120, 0.6)" }}
              />
              <span>Heavy</span>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
