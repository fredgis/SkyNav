import { useCallback } from "react";
import { useCopilotAction, useCopilotChat } from "@copilotkit/react-core";
import { FLIGHT_PHASE_COLORS } from "../lib/types";
import type { BalloonTelemetry, FlightPlan, FlightAlert } from "../lib/types";
import { useFleetState } from "../hooks/useFleetState";

type ChatMessageSender = (msg: { role: string; content: string }) => void;

// ─── BalloonInfoCard ───────────────────────────────────────────────────────

interface BalloonInfoCardProps {
  balloon: BalloonTelemetry;
}

export function BalloonInfoCard({ balloon }: BalloonInfoCardProps) {
  const { selectBalloon } = useFleetState();

  return (
    <div
      style={{
        border: `2px solid ${FLIGHT_PHASE_COLORS[balloon.flight_phase]}`,
        borderRadius: "8px",
        padding: "16px",
        margin: "8px 0",
        backgroundColor: "#f9fafb",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ margin: 0, fontSize: "18px" }}>{balloon.balloon_id}</h3>
        <span
          style={{
            padding: "4px 12px",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: "600",
            backgroundColor: FLIGHT_PHASE_COLORS[balloon.flight_phase],
            color: "white",
          }}
        >
          {balloon.flight_phase.toUpperCase()}
        </span>
      </div>
      <div style={{ marginTop: "12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        <div>
          <div style={{ fontSize: "12px", color: "#6b7280" }}>Altitude</div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>{balloon.altitude_m.toFixed(0)}m</div>
        </div>
        <div>
          <div style={{ fontSize: "12px", color: "#6b7280" }}>Speed</div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>{balloon.speed_kmh.toFixed(1)} km/h</div>
        </div>
        <div>
          <div style={{ fontSize: "12px", color: "#6b7280" }}>Propane</div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>{balloon.propane_level_pct.toFixed(0)}%</div>
        </div>
        <div>
          <div style={{ fontSize: "12px", color: "#6b7280" }}>Temperature</div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>{balloon.temperature_c.toFixed(1)}°C</div>
        </div>
      </div>
      <div style={{ marginTop: "12px", fontSize: "14px", color: "#374151" }}>
        <strong>Pilot:</strong> {balloon.pilot_name} | <strong>Passengers:</strong> {balloon.passenger_count}
      </div>
      <button
        onClick={() => selectBalloon(balloon.balloon_id)}
        style={{
          marginTop: "12px",
          width: "100%",
          padding: "8px 16px",
          backgroundColor: "#3b82f6",
          color: "white",
          border: "none",
          borderRadius: "6px",
          cursor: "pointer",
          fontWeight: "600",
        }}
      >
        Show on Map
      </button>
    </div>
  );
}

// ─── FlightPlanCard ────────────────────────────────────────────────────────

interface FlightPlanCardProps {
  plan: FlightPlan;
}

export function FlightPlanCard({ plan }: FlightPlanCardProps) {
  let appendMessage: ChatMessageSender | null = null;
  try {
    // useCopilotChat may not be available in all render contexts
    const chat = useCopilotChat();
    appendMessage = (chat.appendMessage as unknown as ChatMessageSender) ?? null;
  } catch {
    // gracefully degrade — buttons will fall back to window.alert
  }

  const handleAcceptPlan = useCallback(() => {
    const message = `Accept flight plan ${plan.id}`;
    if (appendMessage) {
      appendMessage({ role: "user", content: message });
    } else {
      window.alert(message);
    }
  }, [plan.id, appendMessage]);

  const handleModifyPlan = useCallback(() => {
    const message = `Modify flight plan ${plan.id}`;
    if (appendMessage) {
      appendMessage({ role: "user", content: message });
    } else {
      window.alert(message);
    }
  }, [plan.id, appendMessage]);

  const scoreColor =
    plan.flyability_score >= 80 ? "#10b981" : plan.flyability_score >= 60 ? "#f59e0b" : "#ef4444";

  return (
    <div
      style={{
        border: "2px solid #e5e7eb",
        borderRadius: "8px",
        padding: "16px",
        margin: "8px 0",
        backgroundColor: "#f9fafb",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ margin: 0, fontSize: "18px" }}>Flight Plan: {plan.id}</h3>
        <div
          style={{
            width: "60px",
            height: "60px",
            borderRadius: "50%",
            border: `4px solid ${scoreColor}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: "700",
            fontSize: "16px",
            color: scoreColor,
          }}
        >
          {plan.flyability_score}
        </div>
      </div>
      <div style={{ marginTop: "12px" }}>
        <div style={{ fontSize: "14px", color: "#374151", marginBottom: "8px" }}>
          <strong>Balloon:</strong> {plan.balloon_name} ({plan.balloon_id})
        </div>
        <div style={{ fontSize: "14px", color: "#374151", marginBottom: "8px" }}>
          <strong>Pilot:</strong> {plan.pilot_name}
        </div>
        <div style={{ fontSize: "14px", color: "#374151", marginBottom: "8px" }}>
          <strong>Departure:</strong> {plan.departure_site} at {plan.takeoff_time}
        </div>
        <div style={{ fontSize: "14px", color: "#374151", marginBottom: "8px" }}>
          <strong>Passengers:</strong> {plan.passenger_count}
        </div>
        <div
          style={{
            fontSize: "14px",
            color: "#374151",
            backgroundColor: "#f3f4f6",
            padding: "8px",
            borderRadius: "4px",
          }}
        >
          <strong>Wind:</strong> {plan.wind_summary}
        </div>
      </div>
      <div style={{ marginTop: "12px", display: "flex", gap: "8px" }}>
        <button
          onClick={handleAcceptPlan}
          style={{
            flex: 1,
            padding: "8px 16px",
            backgroundColor: "#10b981",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          Accept Plan
        </button>
        <button
          onClick={handleModifyPlan}
          style={{
            flex: 1,
            padding: "8px 16px",
            backgroundColor: "#6b7280",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          Modify
        </button>
      </div>
    </div>
  );
}

// ─── AlertCard ─────────────────────────────────────────────────────────────

interface AlertCardProps {
  alert: FlightAlert;
}

export function AlertCard({ alert }: AlertCardProps) {
  const { selectBalloon } = useFleetState();

  let appendMessage: ChatMessageSender | null = null;
  try {
    const chat = useCopilotChat();
    appendMessage = (chat.appendMessage as unknown as ChatMessageSender) ?? null;
  } catch {
    // gracefully degrade
  }

  const handleRecommendAction = useCallback(() => {
    const message = `Recommend action for alert on ${alert.balloon_id}`;
    if (appendMessage) {
      appendMessage({ role: "user", content: message });
    } else {
      window.alert(message);
    }
  }, [alert.balloon_id, appendMessage]);

  const severityConfig = {
    critical: { color: "#ef4444", label: "CRITICAL" },
    warning: { color: "#f59e0b", label: "WARNING" },
    info: { color: "#3b82f6", label: "INFO" },
  };

  const config = severityConfig[alert.severity];

  return (
    <div
      style={{
        border: `2px solid ${config.color}`,
        borderRadius: "8px",
        padding: "16px",
        margin: "8px 0",
        backgroundColor: "#f9fafb",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span
          style={{
            padding: "4px 12px",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: "600",
            backgroundColor: config.color,
            color: "white",
          }}
        >
          {config.label}
        </span>
        <span style={{ fontSize: "12px", color: "#6b7280" }}>
          {new Date(alert.timestamp).toLocaleTimeString()}
        </span>
      </div>
      <div style={{ marginTop: "12px" }}>
        <div style={{ fontSize: "14px", color: "#374151", fontWeight: "600", marginBottom: "4px" }}>
          {alert.balloon_id}
        </div>
        <div style={{ fontSize: "14px", color: "#374151" }}>{alert.message}</div>
      </div>
      <div style={{ marginTop: "12px", display: "flex", gap: "8px" }}>
        <button
          onClick={() => selectBalloon(alert.balloon_id)}
          style={{
            flex: 1,
            padding: "8px 16px",
            backgroundColor: "#3b82f6",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          Show on Map
        </button>
        <button
          onClick={handleRecommendAction}
          style={{
            flex: 1,
            padding: "8px 16px",
            backgroundColor: "#6b7280",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          Recommend Action
        </button>
      </div>
    </div>
  );
}

// ─── ScoringTable ──────────────────────────────────────────────────────────

interface TimeSlot {
  time: string;
  flyability_score: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
  temperature_c: number;
}

interface ScoringTableProps {
  slots: TimeSlot[];
}

export function ScoringTable({ slots }: ScoringTableProps) {
  return (
    <div
      style={{
        border: "2px solid #e5e7eb",
        borderRadius: "8px",
        padding: "16px",
        margin: "8px 0",
        backgroundColor: "#f9fafb",
        overflowX: "auto",
      }}
    >
      <h3 style={{ margin: "0 0 12px 0", fontSize: "18px" }}>Flyability Forecast</h3>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
            <th style={{ padding: "8px", textAlign: "left", color: "#374151" }}>Time</th>
            <th style={{ padding: "8px", textAlign: "center", color: "#374151" }}>Score</th>
            <th style={{ padding: "8px", textAlign: "center", color: "#374151" }}>Wind</th>
            <th style={{ padding: "8px", textAlign: "center", color: "#374151" }}>Temp</th>
            <th style={{ padding: "8px", textAlign: "center", color: "#374151" }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot, idx) => {
            const scoreColor =
              slot.flyability_score >= 80 ? "#10b981" : slot.flyability_score >= 60 ? "#f59e0b" : "#ef4444";
            return (
              <tr key={idx} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: "8px" }}>{slot.time}</td>
                <td style={{ padding: "8px", textAlign: "center" }}>
                  <span
                    style={{
                      padding: "4px 8px",
                      borderRadius: "4px",
                      backgroundColor: scoreColor,
                      color: "white",
                      fontWeight: "600",
                    }}
                  >
                    {slot.flyability_score}
                  </span>
                </td>
                <td style={{ padding: "8px", textAlign: "center" }}>
                  {slot.wind_speed_kmh.toFixed(1)} km/h @ {slot.wind_direction_deg}°
                </td>
                <td style={{ padding: "8px", textAlign: "center" }}>{slot.temperature_c.toFixed(1)}°C</td>
                <td style={{ padding: "8px", textAlign: "center" }}>
                  <button
                    style={{
                      padding: "4px 12px",
                      backgroundColor: "#3b82f6",
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                      fontSize: "12px",
                      fontWeight: "600",
                    }}
                  >
                    Schedule
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── Register CopilotKit Actions ───────────────────────────────────────────

export function useGenerativeUI() {
  useCopilotAction({
    name: "render_balloon_info",
    description: "Render a rich card showing balloon telemetry details",
    parameters: [
      {
        name: "balloon",
        type: "object",
        description: "Balloon telemetry data",
        required: true,
      },
    ],
    handler: async ({ balloon }) => {
      return {
        component: <BalloonInfoCard balloon={balloon as BalloonTelemetry} />,
      };
    },
  });

  useCopilotAction({
    name: "render_flight_plan",
    description: "Render a flight plan card with flyability score",
    parameters: [
      {
        name: "plan",
        type: "object",
        description: "Flight plan data",
        required: true,
      },
    ],
    handler: async ({ plan }) => {
      return {
        component: <FlightPlanCard plan={plan as FlightPlan} />,
      };
    },
  });

  useCopilotAction({
    name: "render_alert",
    description: "Render an alert card with severity badge",
    parameters: [
      {
        name: "alert",
        type: "object",
        description: "Flight alert data",
        required: true,
      },
    ],
    handler: async ({ alert }) => {
      return {
        component: <AlertCard alert={alert as FlightAlert} />,
      };
    },
  });

  useCopilotAction({
    name: "render_scoring_table",
    description: "Render a table of flyability scores by time slot",
    parameters: [
      {
        name: "slots",
        type: "object[]" as const,
        description: "Array of time slots with flyability scores",
        required: true,
      },
    ],
    handler: async ({ slots }) => {
      return {
        component: <ScoringTable slots={slots as unknown as TimeSlot[]} />,
      };
    },
  });
}
