import React, { useState } from "react";
import type { OntologyRelationship } from "@/lib/types";

interface Position {
  x: number;
  y: number;
}

interface OntologyRelationshipVizProps {
  relationship: OntologyRelationship;
  sourcePos: Position;
  targetPos: Position;
  isHighlighted?: boolean;
}

// Unique marker IDs to avoid conflicts between edges
let markerCounter = 0;

export function OntologyRelationshipViz({
  relationship,
  sourcePos,
  targetPos,
  isHighlighted = false,
}: OntologyRelationshipVizProps): React.JSX.Element {
  const [hovered, setHovered] = useState(false);

  const isOneToMany = relationship.relation_type === "one_to_many";
  const color = isHighlighted ? (isOneToMany ? "#005A9E" : "#D97706") : (isOneToMany ? "#0078D4" : "#F59E0B");
  const strokeWidth = isHighlighted ? 3.5 : hovered ? 2.5 : 1.5;
  const opacity = isHighlighted ? 1 : hovered ? 0.85 : 0.5;

  const dx = targetPos.x - sourcePos.x;
  const dy = targetPos.y - sourcePos.y;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (distance < 1) return <g />;

  const nodeRadius = 28;

  const unitX = dx / distance;
  const unitY = dy / distance;

  const startX = sourcePos.x + unitX * nodeRadius;
  const startY = sourcePos.y + unitY * nodeRadius;
  const endX = targetPos.x - unitX * (nodeRadius + 6);
  const endY = targetPos.y - unitY * (nodeRadius + 6);

  // Perpendicular offset for curved edges
  const perpX = -unitY;
  const perpY = unitX;
  const curvature = Math.min(distance * 0.15, 40);
  const ctrlX = (startX + endX) / 2 + perpX * curvature;
  const ctrlY = (startY + endY) / 2 + perpY * curvature;

  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;

  // Label positioning along the curve (slightly offset)
  const labelX = ctrlX;
  const labelY = ctrlY;

  const angleDeg = Math.atan2(endY - startY, endX - startX) * (180 / Math.PI);
  // Flip label text if edge goes right-to-left so text is always readable
  const labelAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;

  const tooltipText = `${relationship.relation_name} (${relationship.relation_type.replace("_", " ")})`;

  // Unique marker id per edge instance
  const [markerId] = useState(() => `arrow-${++markerCounter}`);

  const pathD = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;

  return (
    <g
      className="ontology-edge"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth={isHighlighted ? 12 : 10}
          markerHeight={isHighlighted ? 12 : 10}
          orient="auto"
        >
          <path d="M 0 0 L 12 6 L 0 12 L 3 6 Z" fill={color} opacity={opacity} />
        </marker>
      </defs>

      {/* Invisible fat hit area for hover */}
      <path
        d={pathD}
        fill="none"
        stroke="transparent"
        strokeWidth={16}
        style={{ pointerEvents: "stroke", cursor: "pointer" }}
      >
        <title>{tooltipText}</title>
      </path>

      {/* Visible edge */}
      <path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        opacity={opacity}
        strokeDasharray={isOneToMany ? "none" : "8,4"}
        markerEnd={`url(#${markerId})`}
        style={{ pointerEvents: "none", transition: "stroke-width 0.15s, opacity 0.15s" }}
      >
        {/* Animated dash for many-to-many */}
        {!isOneToMany && (
          <animate
            attributeName="stroke-dashoffset"
            values="24;0"
            dur="1.2s"
            repeatCount="indefinite"
          />
        )}
      </path>

      {/* Edge label — shown on hover or when highlighted */}
      {(hovered || isHighlighted) && (
        <text
          x={labelX}
          y={labelY}
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(${labelAngle}, ${labelX}, ${labelY})`}
          fontSize={10}
          fontWeight={500}
          fill="#333"
          style={{
            pointerEvents: "none",
            userSelect: "none",
            paintOrder: "stroke",
            stroke: "white",
            strokeWidth: 3,
            strokeLinejoin: "round",
          }}
        >
          {relationship.relation_name}
        </text>
      )}

      {/* Small persistent label along edge (subtle) */}
      {!hovered && !isHighlighted && (
        <text
          x={midX + perpX * 8}
          y={midY + perpY * 8}
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(${labelAngle}, ${midX + perpX * 8}, ${midY + perpY * 8})`}
          fontSize={8}
          fill="#999"
          opacity={0.7}
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          {relationship.relation_name}
        </text>
      )}
    </g>
  );
}
