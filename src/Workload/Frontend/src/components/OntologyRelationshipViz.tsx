import React from "react";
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

export function OntologyRelationshipViz({
  relationship,
  sourcePos,
  targetPos,
  isHighlighted = false,
}: OntologyRelationshipVizProps): React.JSX.Element {
  const isOneToMany = relationship.relation_type === "one_to_many";
  const color = isOneToMany ? "#0078D4" : "#F59E0B";
  const strokeWidth = isHighlighted ? 3 : 1.5;
  const opacity = isHighlighted ? 1 : 0.6;

  const dx = targetPos.x - sourcePos.x;
  const dy = targetPos.y - sourcePos.y;
  const distance = Math.sqrt(dx * dx + dy * dy);

  const arrowSize = 8;
  const diamondSize = 6;
  const nodeRadius = 20;

  const unitX = dx / distance;
  const unitY = dy / distance;

  const startX = sourcePos.x + unitX * nodeRadius;
  const startY = sourcePos.y + unitY * nodeRadius;
  const endX = targetPos.x - unitX * nodeRadius;
  const endY = targetPos.y - unitY * nodeRadius;

  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;

  const angle = Math.atan2(dy, dx);

  const tooltipText = `${relationship.relation_name} (${relationship.relation_type})`;

  return (
    <g className="ontology-edge">
      {isOneToMany ? (
        <>
          <line
            x1={startX}
            y1={startY}
            x2={endX}
            y2={endY}
            stroke={color}
            strokeWidth={strokeWidth}
            opacity={opacity}
            markerEnd="url(#arrow-one-to-many)"
          />
          <defs>
            <marker
              id="arrow-one-to-many"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth={arrowSize}
              markerHeight={arrowSize}
              orient="auto"
            >
              <path
                d="M 0 0 L 10 5 L 0 10 z"
                fill={color}
                opacity={opacity}
              />
            </marker>
          </defs>
        </>
      ) : (
        <>
          <line
            x1={startX}
            y1={startY}
            x2={endX}
            y2={endY}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray="5,5"
            opacity={opacity}
          />
          <g
            transform={`translate(${startX},${startY}) rotate(${(angle * 180) / Math.PI})`}
          >
            <path
              d={`M 0,-${diamondSize} L ${diamondSize},0 L 0,${diamondSize} L -${diamondSize},0 Z`}
              fill={color}
              opacity={opacity}
            />
          </g>
          <g
            transform={`translate(${endX},${endY}) rotate(${(angle * 180) / Math.PI})`}
          >
            <path
              d={`M 0,-${diamondSize} L ${diamondSize},0 L 0,${diamondSize} L -${diamondSize},0 Z`}
              fill={color}
              opacity={opacity}
            />
          </g>
        </>
      )}
      <title>{tooltipText}</title>
      <rect
        x={midX - 40}
        y={midY - 10}
        width={80}
        height={20}
        fill="transparent"
        style={{ pointerEvents: "all" }}
      >
        <title>{tooltipText}</title>
      </rect>
    </g>
  );
}
