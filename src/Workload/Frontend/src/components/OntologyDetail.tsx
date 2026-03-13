import React from "react";
import type { OntologyEntity } from "@/lib/types";
import {
  Card,
  CardHeader,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Button,
} from "@fluentui/react-components";
import { Dismiss24Regular } from "@fluentui/react-icons";

interface OntologyDetailProps {
  entity: OntologyEntity | null;
  onClose: () => void;
}

const entityIcons: Record<OntologyEntity["entity_type"], string> = {
  Balloon: "🎈",
  Pilot: "👨‍✈️",
  Flight: "✈️",
  Site: "📍",
  RestrictedZone: "🚫",
  WeatherWindow: "🌤️",
};

export function OntologyDetail({
  entity,
  onClose,
}: OntologyDetailProps): React.JSX.Element | null {
  if (!entity) return null;

  const icon = entityIcons[entity.entity_type];

  const propertyEntries = Object.entries(entity.properties);
  const relationshipEntries = Object.entries(entity.relationships);

  return (
    <div
      style={{
        position: "absolute",
        right: 0,
        top: 0,
        bottom: 0,
        width: "320px",
        backgroundColor: "white",
        borderLeft: "1px solid #e0e0e0",
        boxShadow: "-2px 0 8px rgba(0,0,0,0.1)",
        animation: "slideIn 0.3s ease-out",
        overflowY: "auto",
        zIndex: 1000,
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
      <Card style={{ border: "none", height: "100%" }}>
        <CardHeader
          header={
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "18px",
                fontWeight: 600,
              }}
            >
              <span>{icon}</span>
              <div>
                <div>{entity.entity_type}</div>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 400,
                    color: "#666",
                  }}
                >
                  {entity.id}
                </div>
              </div>
            </div>
          }
          action={
            <Button
              appearance="subtle"
              icon={<Dismiss24Regular />}
              onClick={onClose}
              aria-label="Close panel"
            />
          }
        />

        <div style={{ padding: "16px" }}>
          {propertyEntries.length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <h3 style={{ fontSize: "14px", fontWeight: 600, marginBottom: "8px" }}>
                Properties
              </h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Key</TableHeaderCell>
                    <TableHeaderCell>Value</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {propertyEntries.map(([key, value]) => (
                    <TableRow key={key}>
                      <TableCell style={{ fontWeight: 500, fontSize: "12px" }}>
                        {key}
                      </TableCell>
                      <TableCell style={{ fontSize: "12px" }}>
                        {formatPropertyValue(value)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {relationshipEntries.length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <h3 style={{ fontSize: "14px", fontWeight: 600, marginBottom: "8px" }}>
                Relationships
              </h3>
              {relationshipEntries.map(([relType, relIds]) => (
                <div key={relType} style={{ marginBottom: "12px" }}>
                  <div
                    style={{
                      fontSize: "12px",
                      fontWeight: 500,
                      color: "#666",
                      marginBottom: "4px",
                    }}
                  >
                    {relType}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "4px",
                    }}
                  >
                    {relIds.map((id) => (
                      <Button
                        key={id}
                        appearance="subtle"
                        size="small"
                        style={{
                          fontSize: "11px",
                          padding: "2px 8px",
                          backgroundColor: "#f0f0f0",
                        }}
                      >
                        {id}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function formatPropertyValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "-";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}
