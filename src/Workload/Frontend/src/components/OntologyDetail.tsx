import React from "react";
import type { OntologyEntity } from "@/lib/types";
import { Button, Tooltip } from "@fluentui/react-components";
import { Dismiss24Regular } from "@fluentui/react-icons";

interface OntologyDetailProps {
  entity: OntologyEntity | null;
  entities: OntologyEntity[];
  onClose: () => void;
  onNavigateToEntity: (entity: OntologyEntity) => void;
}

const entityConfig: Record<OntologyEntity["entity_type"], { icon: string; color: string; label: string }> = {
  Balloon: { icon: "🎈", color: "#0078D4", label: "Balloon" },
  Pilot: { icon: "👨‍✈️", color: "#10B981", label: "Pilot" },
  Flight: { icon: "✈️", color: "#F59E0B", label: "Flight" },
  Site: { icon: "📍", color: "#8B5CF6", label: "Site" },
  RestrictedZone: { icon: "🚫", color: "#EF4444", label: "Restricted Zone" },
  WeatherWindow: { icon: "🌤️", color: "#06B6D4", label: "Weather Window" },
};

export function OntologyDetail({
  entity,
  entities,
  onClose,
  onNavigateToEntity,
}: OntologyDetailProps): React.JSX.Element | null {
  if (!entity) return null;

  const config = entityConfig[entity.entity_type];
  const propertyEntries = Object.entries(entity.properties);
  const relationshipEntries = Object.entries(entity.relationships);

  const handleRelClick = (targetId: string): void => {
    const found = entities.find((e) => e.id === targetId);
    if (found) onNavigateToEntity(found);
  };

  // Try to infer entity type for a relationship target by searching entities
  const inferTargetType = (targetId: string): OntologyEntity["entity_type"] | null => {
    const found = entities.find((e) => e.id === targetId);
    return found ? found.entity_type : null;
  };

  return (
    <div
      style={{
        position: "absolute",
        right: 0,
        top: 0,
        bottom: 0,
        width: "380px",
        backgroundColor: "white",
        borderLeft: "1px solid #e0e0e0",
        boxShadow: "-4px 0 16px rgba(0,0,0,0.1)",
        animation: "slideIn 0.3s ease-out",
        overflowY: "auto",
        zIndex: 1000,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>
        {`
          @keyframes slideIn {
            from { transform: translateX(100%); }
            to { transform: translateX(0); }
          }
        `}
      </style>

      {/* Color bar header */}
      <div style={{ backgroundColor: config.color, height: 6, flexShrink: 0 }} />

      {/* Header */}
      <div
        style={{
          padding: "16px 20px 12px",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          borderBottom: "1px solid #f0f0f0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
          <span
            style={{
              width: 42,
              height: 42,
              borderRadius: "50%",
              backgroundColor: config.color + "18",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              flexShrink: 0,
            }}
          >
            {config.icon}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 17, fontWeight: 600 }}>{entity.id}</span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 10,
                  backgroundColor: config.color,
                  color: "white",
                  whiteSpace: "nowrap",
                }}
              >
                {config.label}
              </span>
            </div>
          </div>
        </div>
        <Button
          appearance="subtle"
          icon={<Dismiss24Regular />}
          onClick={onClose}
          aria-label="Close panel"
          style={{ flexShrink: 0, marginTop: -4 }}
        />
      </div>

      {/* Content */}
      <div style={{ padding: "16px 20px", flex: 1 }}>
        {/* Properties */}
        {propertyEntries.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: "#444", textTransform: "uppercase", letterSpacing: 0.5 }}>
              Properties
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {propertyEntries.map(([key, value]) => (
                <div
                  key={key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    padding: "8px 0",
                    borderBottom: "1px solid #f5f5f5",
                    gap: 12,
                  }}
                >
                  <span style={{ fontWeight: 500, fontSize: 12, color: "#666", flexShrink: 0, minWidth: 80 }}>
                    {formatKeyLabel(key)}
                  </span>
                  <PropertyValue value={value} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Relationships */}
        {relationshipEntries.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: "#444", textTransform: "uppercase", letterSpacing: 0.5 }}>
              Relationships
            </h3>
            {relationshipEntries.map(([relType, relIds]) => (
              <div key={relType} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 500, color: "#888", marginBottom: 6, textTransform: "capitalize" }}>
                  {relType.replace(/_/g, " ")}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {relIds.map((id) => {
                    const targetType = inferTargetType(id);
                    const targetCfg = targetType ? entityConfig[targetType] : null;
                    return (
                      <button
                        key={id}
                        onClick={() => handleRelClick(id)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 12,
                          fontWeight: 500,
                          padding: "4px 10px",
                          borderRadius: 14,
                          border: `1px solid ${targetCfg ? targetCfg.color + "40" : "#ddd"}`,
                          backgroundColor: targetCfg ? targetCfg.color + "10" : "#f5f5f5",
                          color: targetCfg ? targetCfg.color : "#555",
                          cursor: targetCfg ? "pointer" : "default",
                          transition: "background-color 0.15s, transform 0.1s",
                        }}
                        onMouseEnter={(e) => {
                          if (targetCfg) {
                            e.currentTarget.style.backgroundColor = targetCfg.color + "22";
                            e.currentTarget.style.transform = "scale(1.05)";
                          }
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = targetCfg ? targetCfg.color + "10" : "#f5f5f5";
                          e.currentTarget.style.transform = "scale(1)";
                        }}
                      >
                        {targetCfg && <span style={{ fontSize: 13 }}>{targetCfg.icon}</span>}
                        {id}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PropertyValue({ value }: { value: unknown }): React.JSX.Element {
  const formatted = formatPropertyValue(value);
  const isLong = formatted.length > 50;
  const isDate = typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);
  const isNumber = typeof value === "number";

  let display = formatted;
  if (isDate) {
    try {
      display = new Date(value as string).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      display = formatted;
    }
  } else if (isNumber) {
    const num = value as number;
    display = Number.isInteger(num) ? num.toLocaleString() : num.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }

  if (isLong) {
    return (
      <Tooltip content={formatted} relationship="description">
        <span
          style={{
            fontSize: 12,
            color: "#333",
            textAlign: "right",
            maxWidth: 180,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            display: "inline-block",
            cursor: "help",
          }}
        >
          {display}
        </span>
      </Tooltip>
    );
  }

  return (
    <span style={{ fontSize: 12, color: "#333", textAlign: "right", wordBreak: "break-word" }}>
      {display}
    </span>
  );
}

function formatPropertyValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatKeyLabel(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
