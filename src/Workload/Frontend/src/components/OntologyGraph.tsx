import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide,
  type Simulation,
  type SimulationNodeDatum,
  type SimulationLinkDatum,
} from "d3-force";
import type { OntologyEntity, OntologyRelationship } from "@/lib/types";
import { OntologyRelationshipViz } from "./OntologyRelationshipViz";

interface GraphNode extends SimulationNodeDatum {
  id: string;
  type: OntologyEntity["entity_type"];
  entity: OntologyEntity;
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  relationship: OntologyRelationship;
}

interface OntologyGraphProps {
  entities: OntologyEntity[];
  relationships: OntologyRelationship[];
  selectedEntityId: string | null;
  onSelect: (entity: OntologyEntity) => void;
}

const entityConfig: Record<
  OntologyEntity["entity_type"],
  { icon: string; color: string }
> = {
  Balloon: { icon: "🎈", color: "#0078D4" },
  Pilot: { icon: "👨‍✈️", color: "#10B981" },
  Flight: { icon: "✈️", color: "#F59E0B" },
  Site: { icon: "📍", color: "#8B5CF6" },
  RestrictedZone: { icon: "🚫", color: "#EF4444" },
  WeatherWindow: { icon: "🌤️", color: "#06B6D4" },
};

/** Target ~30 fps: minimum ms between React re-renders */
const FRAME_INTERVAL_MS = 1000 / 30;

export function OntologyGraph({
  entities,
  relationships,
  selectedEntityId,
  onSelect,
}: OntologyGraphProps): React.JSX.Element {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<Simulation<GraphNode, GraphLink> | null>(null);

  // Keep node/link data in refs to avoid per-tick re-renders
  const nodesRef = useRef<GraphNode[]>([]);
  const linksRef = useRef<GraphLink[]>([]);

  // A simple counter state – incrementing this is the only thing that triggers a React re-render
  const [renderTick, setRenderTick] = useState(0);

  // RAF handle + last-render timestamp for throttling
  const frameRequestRef = useRef<number | null>(null);
  const lastRenderTimeRef = useRef(0);

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const draggedNodeRef = useRef<GraphNode | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setDimensions({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });

    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const graphNodes: GraphNode[] = entities.map((entity) => ({
      id: `${entity.entity_type}-${entity.id}`,
      type: entity.entity_type,
      entity,
      x: dimensions.width / 2 + (Math.random() - 0.5) * 100,
      y: dimensions.height / 2 + (Math.random() - 0.5) * 100,
    }));

    const nodeMap = new Map(graphNodes.map((n) => [n.id, n]));

    const graphLinks: GraphLink[] = [];
    relationships.forEach((rel) => {
      entities.forEach((sourceEntity) => {
        if (sourceEntity.entity_type !== rel.source_type) return;

        const targetIds = sourceEntity.relationships[rel.relation_name] || [];
        targetIds.forEach((targetId) => {
          const sourceNode = nodeMap.get(
            `${sourceEntity.entity_type}-${sourceEntity.id}`
          );
          const targetNode = nodeMap.get(`${rel.target_type}-${targetId}`);

          if (sourceNode && targetNode) {
            graphLinks.push({
              source: sourceNode,
              target: targetNode,
              relationship: rel,
            });
          }
        });
      });
    });

    // Store in refs (no re-render yet)
    nodesRef.current = graphNodes;
    linksRef.current = graphLinks;
    // Trigger one initial render so the SVG shows the nodes
    setRenderTick((t) => t + 1);

    const simulation = forceSimulation(graphNodes)
      .force(
        "link",
        forceLink<GraphNode, GraphLink>(graphLinks)
          .id((d) => d.id)
          .distance((d) => (d.relationship.relation_type === "one_to_many" ? 120 : 150))
      )
      .force("charge", forceManyBody<GraphNode>().strength(-300))
      .force("center", forceCenter(dimensions.width / 2, dimensions.height / 2))
      .force("collide", forceCollide<GraphNode>(50))
      .on("tick", () => {
        // d3 mutates graphNodes/graphLinks in place — refs already point to them.
        // Schedule a React re-render via rAF, throttled to ~30 fps.
        if (frameRequestRef.current != null) return; // already scheduled
        frameRequestRef.current = requestAnimationFrame(() => {
          frameRequestRef.current = null;
          const now = performance.now();
          if (now - lastRenderTimeRef.current >= FRAME_INTERVAL_MS) {
            lastRenderTimeRef.current = now;
            setRenderTick((t) => t + 1);
          }
        });
      });

    simulationRef.current = simulation;

    return () => {
      simulation.stop();
      if (frameRequestRef.current != null) {
        cancelAnimationFrame(frameRequestRef.current);
        frameRequestRef.current = null;
      }
    };
  }, [entities, relationships, dimensions]);

  // Read from refs on every render triggered by renderTick
  const nodes = nodesRef.current;
  const links = linksRef.current;
  // Keep renderTick referenced so the linter doesn't strip it
  void renderTick;

  const handleNodeClick = useCallback(
    (node: GraphNode) => {
      onSelect(node.entity);
    },
    [onSelect]
  );

  const handleMouseDown = useCallback((node: GraphNode) => {
    draggedNodeRef.current = node;
    if (simulationRef.current) {
      simulationRef.current.alphaTarget(0.3).restart();
    }
  }, []);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (!draggedNodeRef.current || !svgRef.current) return;

      const svg = svgRef.current;
      const rect = svg.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      draggedNodeRef.current.fx = x;
      draggedNodeRef.current.fy = y;
    },
    []
  );

  const handleMouseUp = useCallback(() => {
    if (draggedNodeRef.current) {
      draggedNodeRef.current.fx = null;
      draggedNodeRef.current.fy = null;
      draggedNodeRef.current = null;
    }
    if (simulationRef.current) {
      simulationRef.current.alphaTarget(0);
    }
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <svg
        ref={svgRef}
        width={dimensions.width}
        height={dimensions.height}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ cursor: draggedNodeRef.current ? "grabbing" : "default" }}
      >
        <g>
          {links.map((link, index) => {
            const source = link.source as GraphNode;
            const target = link.target as GraphNode;
            const isHighlighted =
              selectedEntityId === source.id || selectedEntityId === target.id;

            return (
              <OntologyRelationshipViz
                key={`${source.id}-${target.id}-${index}`}
                relationship={link.relationship}
                sourcePos={{ x: source.x || 0, y: source.y || 0 }}
                targetPos={{ x: target.x || 0, y: target.y || 0 }}
                isHighlighted={isHighlighted}
              />
            );
          })}

          {nodes.map((node) => {
            const config = entityConfig[node.type];
            const isSelected =
              selectedEntityId === `${node.entity.entity_type}-${node.entity.id}`;
            const scale = isSelected ? 1.2 : 1;
            const strokeWidth = isSelected ? 3 : 1;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x || 0},${node.y || 0})`}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  handleMouseDown(node);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleNodeClick(node);
                }}
                style={{ cursor: "pointer" }}
              >
                <circle
                  r={20 * scale}
                  fill={config.color}
                  stroke={isSelected ? "#000" : "#fff"}
                  strokeWidth={strokeWidth}
                  opacity={0.9}
                />
                <text
                  textAnchor="middle"
                  dy={5}
                  fontSize={16 * scale}
                  style={{ pointerEvents: "none", userSelect: "none" }}
                >
                  {config.icon}
                </text>
                <text
                  textAnchor="middle"
                  dy={35}
                  fontSize={11}
                  fontWeight={isSelected ? 600 : 400}
                  style={{ pointerEvents: "none", userSelect: "none" }}
                >
                  {node.entity.id}
                </text>
                <title>
                  {node.type} - {node.entity.id} ({Object.keys(node.entity.properties).length}{" "}
                  properties)
                </title>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
