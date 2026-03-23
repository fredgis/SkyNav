import { Badge } from "@fluentui/react-components";
import type { BalloonTelemetry, FlightAlert } from "@/lib/types";
import { FLIGHT_PHASE_COLORS } from "@/lib/types";

interface StatusBarProps {
  balloons: BalloonTelemetry[];
  alerts: FlightAlert[];
  lastUpdate: Date | null;
}

export function StatusBar({ balloons, alerts, lastUpdate }: StatusBarProps) {
  const phaseCounts = balloons.reduce(
    (acc, b) => {
      acc[b.flight_phase] = (acc[b.flight_phase] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const severityCounts = alerts.reduce(
    (acc, a) => {
      acc[a.severity] = (acc[a.severity] || 0) + 1;
      return acc;
    },
    { info: 0, warning: 0, critical: 0 }
  );

  const isConnected = lastUpdate
    ? Date.now() - lastUpdate.getTime() < 10000
    : false;

  return (
    <div
      style={{
        height: "48px",
        background: "#F9FAFB",
        borderTop: "1px solid #E5E7EB",
        display: "flex",
        alignItems: "center",
        padding: "0 16px",
        gap: "24px",
        fontSize: "0.875rem",
      }}
    >
      {/* Fleet Status */}
      <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
        <span style={{ fontWeight: 600, color: "#374151" }}>Fleet:</span>
        {Object.entries(phaseCounts).map(([phase, count]) => (
          <div key={phase} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background:
                  FLIGHT_PHASE_COLORS[phase as keyof typeof FLIGHT_PHASE_COLORS],
              }}
            />
            <span style={{ color: "#6B7280" }}>
              {phase}: {count}
            </span>
          </div>
        ))}
      </div>

      {/* Separator */}
      <div style={{ width: "1px", height: "24px", background: "#D1D5DB" }} />

      {/* Alerts */}
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <span style={{ fontWeight: 600, color: "#374151" }}>Alerts:</span>
        {severityCounts.critical > 0 && (
          <Badge appearance="filled" color="danger">
            {severityCounts.critical} Critical
          </Badge>
        )}
        {severityCounts.warning > 0 && (
          <Badge appearance="filled" color="warning">
            {severityCounts.warning} Warning
          </Badge>
        )}
        {severityCounts.info > 0 && (
          <Badge appearance="outline" color="informative">
            {severityCounts.info} Info
          </Badge>
        )}
        {alerts.length === 0 && (
          <span style={{ color: "#10B981" }}>✓ All Clear</span>
        )}
      </div>

      {/* Separator */}
      <div style={{ width: "1px", height: "24px", background: "#D1D5DB" }} />

      {/* Connection Status */}
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <div
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: isConnected ? "#10B981" : "#EF4444",
          }}
        />
        <span style={{ color: "#6B7280" }}>
          {isConnected ? "Connected" : "Disconnected"}
        </span>
      </div>

      {/* Last Update */}
      <div style={{ marginLeft: "auto", color: "#9CA3AF" }}>
        {lastUpdate
          ? `Updated ${lastUpdate.toLocaleTimeString()}`
          : "No data"}
      </div>
    </div>
  );
}
