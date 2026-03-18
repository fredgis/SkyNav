import { TabList, Tab, Card, Button } from "@fluentui/react-components";
import { Dismiss24Regular } from "@fluentui/react-icons";
import { useState } from "react";
import type { BalloonTelemetry } from "@/lib/types";

interface BalloonDetailProps {
  balloon: BalloonTelemetry | null;
  onClose: () => void;
}

export function BalloonDetail({ balloon, onClose }: BalloonDetailProps) {
  const [selectedTab, setSelectedTab] = useState<string>("info");

  if (!balloon) return null;

  return (
    <div
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      style={{
        position: "absolute",
        right: 16,
        top: 16,
        bottom: 16,
        width: "360px",
        maxWidth: "calc(100% - 32px)",
        background: "white",
        boxShadow: "-4px 0 12px rgba(0,0,0,0.15)",
        borderRadius: 16,
        border: "1px solid #E5E7EB",
        zIndex: 700,
        display: "flex",
        flexDirection: "column",
        animation: "slideIn 0.3s ease-out",
      }}
    >
      <style>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>

      {/* Header */}
      <div
        style={{
          padding: "16px",
          borderBottom: "1px solid #E5E7EB",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>
            {balloon.balloon_id}
          </h2>
          <p style={{ margin: "4px 0 0", color: "#6B7280", fontSize: "0.9em" }}>
            Pilot: {balloon.pilot_name ?? "Unknown"}
          </p>
        </div>
        <Button
          appearance="subtle"
          icon={<Dismiss24Regular />}
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          aria-label="Close"
        />
      </div>

      {/* Tabs */}
      <TabList selectedValue={selectedTab} onTabSelect={(_, data) => setSelectedTab(data.value as string)}>
        <Tab value="info">Info</Tab>
        <Tab value="history">History</Tab>
        <Tab value="alerts">Alerts</Tab>
        <Tab value="weather">Weather</Tab>
      </TabList>

      {/* Content */}
      <div style={{ flex: 1, overflow: "auto", padding: "16px" }}>
        {selectedTab === "info" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <Card>
              <h3 style={{ margin: "0 0 12px", fontSize: "1rem" }}>Position</h3>
              <InfoRow label="Latitude" value={(balloon.latitude ?? 0).toFixed(6)} />
              <InfoRow label="Longitude" value={(balloon.longitude ?? 0).toFixed(6)} />
              <InfoRow label="Altitude" value={`${(balloon.altitude_m ?? 0).toFixed(0)} m`} />
              <InfoRow label="Heading" value={`${(balloon.heading_deg ?? 0).toFixed(0)}°`} />
              <InfoRow label="Speed" value={`${(balloon.speed_kmh ?? 0).toFixed(1)} km/h`} />
            </Card>

            <Card>
              <h3 style={{ margin: "0 0 12px", fontSize: "1rem" }}>Status</h3>
              <InfoRow label="Phase" value={balloon.flight_phase ?? "unknown"} />
              <InfoRow
                label="Propane"
                value={`${(balloon.propane_level_pct ?? 0).toFixed(0)}%`}
                valueColor={(balloon.propane_level_pct ?? 100) < 20 ? "#DC2626" : undefined}
              />
              <InfoRow
                label="Battery"
                value={`${(balloon.battery_pct ?? 0).toFixed(0)}%`}
                valueColor={(balloon.battery_pct ?? 100) < 20 ? "#DC2626" : undefined}
              />
              <InfoRow label="Passengers" value={String(balloon.passenger_count ?? 0)} />
              <InfoRow
                label="Temperature"
                value={`${(balloon.temperature_c ?? 0).toFixed(1)}°C`}
              />
            </Card>

            <Card>
              <h3 style={{ margin: "0 0 12px", fontSize: "1rem" }}>Wind</h3>
              <InfoRow
                label="Wind Speed"
                value={`${(balloon.wind_speed_kmh ?? 0).toFixed(1)} km/h`}
              />
              <InfoRow
                label="Wind Direction"
                value={`${(balloon.wind_direction_deg ?? 0).toFixed(0)}°`}
              />
            </Card>

            <Card>
              <h3 style={{ margin: "0 0 12px", fontSize: "1rem" }}>Telemetry</h3>
              <InfoRow
                label="Last Update"
                value={new Date(balloon.timestamp).toLocaleTimeString()}
              />
            </Card>
          </div>
        )}

        {selectedTab === "history" && (
          <div>
            <p style={{ color: "#6B7280", fontStyle: "italic" }}>
              Flight history will be displayed here (future implementation)
            </p>
          </div>
        )}

        {selectedTab === "alerts" && (
          <div>
            <p style={{ color: "#6B7280", fontStyle: "italic" }}>
              Active alerts will be displayed here (future implementation)
            </p>
          </div>
        )}

        {selectedTab === "weather" && (
          <div>
            <p style={{ color: "#6B7280", fontStyle: "italic" }}>
              Weather forecast will be displayed here (future implementation)
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "8px 0",
        borderBottom: "1px solid #F3F4F6",
      }}
    >
      <span style={{ color: "#6B7280", fontSize: "0.9em" }}>{label}</span>
      <span style={{ fontWeight: 500, color: valueColor }}>{value}</span>
    </div>
  );
}
