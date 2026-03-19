import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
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

const KNOWN_ENTITY_CONFIG: Record<
  string,
  { icon: string; color: string; label: string }
> = {
  Balloon: { icon: "🎈", color: "#0078D4", label: "Balloons" },
  Pilot: { icon: "👨‍✈️", color: "#10B981", label: "Pilots" },
  Flight: { icon: "✈️", color: "#F59E0B", label: "Flights" },
  Site: { icon: "📍", color: "#8B5CF6", label: "Sites" },
  RestrictedZone: { icon: "🚫", color: "#EF4444", label: "Restricted Zones" },
  WeatherWindow: { icon: "🌤️", color: "#06B6D4", label: "Weather Windows" },
  PilotBalloonCertification: { icon: "📜", color: "#F97316", label: "Certifications" },
};

const FALLBACK_COLORS = ["#6366F1", "#EC4899", "#14B8A6", "#84CC16", "#A855F7", "#F43F5E"];

function getEntityConfig(type: string): { icon: string; color: string; label: string } {
  if (KNOWN_ENTITY_CONFIG[type]) return KNOWN_ENTITY_CONFIG[type];
  const hash = Array.from(type).reduce((h, c) => h + c.charCodeAt(0), 0);
  return {
    icon: "📦",
    color: FALLBACK_COLORS[hash % FALLBACK_COLORS.length] ?? "#6366F1",
    label: type.replace(/([a-z])([A-Z])/g, "$1 $2"),
  };
}

const NODE_RADIUS = 28;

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

  // Zoom/Pan state
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, w: 800, h: 600 });
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });

  // Node entry animation tracking
  const [animatedNodes, setAnimatedNodes] = useState<Set<string>>(new Set());
  const animationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        setDimensions({ width: w, height: h });
        setViewBox((prev) => ({ ...prev, w, h }));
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

    // Map by entity_type name for schema-level relationship linking
    const nodeByType = new Map(graphNodes.map((n) => [n.entity.entity_type, n]));

    const graphLinks: GraphLink[] = [];

    // Schema-level linking: each OntologyRelationship connects source_type → target_type
    relationships.forEach((rel) => {
      const sourceNode = nodeByType.get(rel.source_type);
      const targetNode = nodeByType.get(rel.target_type);
      if (sourceNode && targetNode) {
        graphLinks.push({
          source: sourceNode,
          target: targetNode,
          relationship: rel,
        });
      }
    });

    // Store in refs (no re-render yet)
    nodesRef.current = graphNodes;
    linksRef.current = graphLinks;
    // Trigger one initial render so the SVG shows the nodes
    setRenderTick((t) => t + 1);

    // Trigger entry animation
    setAnimatedNodes(new Set());
    if (animationTimerRef.current) clearTimeout(animationTimerRef.current);
    animationTimerRef.current = setTimeout(() => {
      setAnimatedNodes(new Set(graphNodes.map((n) => n.id)));
    }, 50);

    const simulation = forceSimulation(graphNodes)
      .force(
        "link",
        forceLink<GraphNode, GraphLink>(graphLinks)
          .id((d) => d.id)
          .distance((d) => (d.relationship.relation_type === "one_to_many" ? 140 : 170))
      )
      .force("charge", forceManyBody<GraphNode>().strength(-400))
      .force("center", forceCenter(dimensions.width / 2, dimensions.height / 2))
      .force("collide", forceCollide<GraphNode>(60))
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
      if (animationTimerRef.current) clearTimeout(animationTimerRef.current);
    };
  }, [entities, relationships, dimensions]);

  // Read from refs on every render triggered by renderTick
  const nodes = nodesRef.current;
  const links = linksRef.current;
  // Keep renderTick referenced so the linter doesn't strip it
  void renderTick;

  // Connected node IDs for the selected entity
  const connectedNodeIds = useMemo(() => {
    if (!selectedEntityId) return new Set<string>();
    const ids = new Set<string>();
    links.forEach((link) => {
      const s = (link.source as GraphNode).id;
      const t = (link.target as GraphNode).id;
      if (s === selectedEntityId) ids.add(t);
      if (t === selectedEntityId) ids.add(s);
    });
    return ids;
  }, [selectedEntityId, links]);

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
      // Node drag
      if (draggedNodeRef.current && svgRef.current) {
        const svg = svgRef.current;
        const rect = svg.getBoundingClientRect();
        // Convert screen coords to viewBox coords
        const scaleX = viewBox.w / rect.width;
        const scaleY = viewBox.h / rect.height;
        const x = viewBox.x + (event.clientX - rect.left) * scaleX;
        const y = viewBox.y + (event.clientY - rect.top) * scaleY;
        draggedNodeRef.current.fx = x;
        draggedNodeRef.current.fy = y;
        return;
      }

      // Canvas pan
      if (isPanning.current) {
        const dx = event.clientX - panStart.current.x;
        const dy = event.clientY - panStart.current.y;
        panStart.current = { x: event.clientX, y: event.clientY };
        const svg = svgRef.current;
        if (!svg) return;
        const rect = svg.getBoundingClientRect();
        const scaleX = viewBox.w / rect.width;
        const scaleY = viewBox.h / rect.height;
        setViewBox((v) => ({
          ...v,
          x: v.x - dx * scaleX,
          y: v.y - dy * scaleY,
        }));
      }
    },
    [viewBox]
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
    isPanning.current = false;
  }, []);

  const handleSvgMouseDown = useCallback((event: React.MouseEvent<SVGSVGElement>) => {
    // Only start pan if clicking on the background (not a node)
    if ((event.target as SVGElement).tagName === "svg" || (event.target as SVGElement).tagName === "rect") {
      isPanning.current = true;
      panStart.current = { x: event.clientX, y: event.clientY };
    }
  }, []);

  const handleWheel = useCallback((event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const zoomFactor = event.deltaY > 0 ? 1.1 : 0.9;

    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseXRatio = (event.clientX - rect.left) / rect.width;
    const mouseYRatio = (event.clientY - rect.top) / rect.height;

    setViewBox((v) => {
      const newW = v.w * zoomFactor;
      const newH = v.h * zoomFactor;
      const newX = v.x + (v.w - newW) * mouseXRatio;
      const newY = v.y + (v.h - newH) * mouseYRatio;
      return { x: newX, y: newY, w: newW, h: newH };
    });
  }, []);

  const handleZoomIn = useCallback(() => {
    setViewBox((v) => ({
      x: v.x + v.w * 0.1,
      y: v.y + v.h * 0.1,
      w: v.w * 0.8,
      h: v.h * 0.8,
    }));
  }, []);

  const handleZoomOut = useCallback(() => {
    setViewBox((v) => ({
      x: v.x - v.w * 0.125,
      y: v.y - v.h * 0.125,
      w: v.w * 1.25,
      h: v.h * 1.25,
    }));
  }, []);

  const handleResetView = useCallback(() => {
    if (nodes.length === 0) {
      setViewBox({ x: 0, y: 0, w: dimensions.width, h: dimensions.height });
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach((n) => {
      const nx = n.x ?? 0;
      const ny = n.y ?? 0;
      if (nx < minX) minX = nx;
      if (ny < minY) minY = ny;
      if (nx > maxX) maxX = nx;
      if (ny > maxY) maxY = ny;
    });
    const padding = 80;
    const w = Math.max(maxX - minX + padding * 2, 200);
    const h = Math.max(maxY - minY + padding * 2, 200);
    setViewBox({ x: minX - padding, y: minY - padding, w, h });
  }, [nodes, dimensions]);

  // Legend data — unique types present
  const presentTypes = useMemo(() => {
    return Array.from(new Set(nodes.map((n) => n.type)));
  }, [nodes]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
        background: "radial-gradient(ellipse at center, #EBF0F7 0%, #F8F9FB 50%, #FFFFFF 100%)",
      }}
    >
      <svg
        ref={svgRef}
        width={dimensions.width}
        height={dimensions.height}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
        onMouseDown={handleSvgMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        style={{ cursor: draggedNodeRef.current ? "grabbing" : isPanning.current ? "grabbing" : "default" }}
      >
        {/* SVG defs for glow filter */}
        <defs>
          <filter id="node-shadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000" floodOpacity="0.12" />
          </filter>
          <filter id="node-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feFlood floodColor="#0078D4" floodOpacity="0.5" result="color" />
            <feComposite in="color" in2="blur" operator="in" result="glow" />
            <feMerge>
              <feMergeNode in="glow" />
              <feMergeNode in="glow" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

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
            const config = getEntityConfig(node.type);
            const nodeId = `${node.entity.entity_type}-${node.entity.id}`;
            const isSelected = selectedEntityId === nodeId;
            const isConnected = connectedNodeIds.has(nodeId);
            const isAnimated = animatedNodes.has(node.id);
            const dimmed = selectedEntityId !== null && !isSelected && !isConnected;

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
                style={{
                  cursor: "pointer",
                  opacity: isAnimated ? (dimmed ? 0.35 : 1) : 0,
                  transform: isAnimated ? "scale(1)" : "scale(0.3)",
                  transition: "opacity 0.4s ease-out, transform 0.4s ease-out",
                }}
              >
                {/* Type label above */}
                <text
                  textAnchor="middle"
                  dy={-NODE_RADIUS - 10}
                  fontSize={9}
                  fontWeight={400}
                  fill="#999"
                  style={{ pointerEvents: "none", userSelect: "none" }}
                >
                  {node.type}
                </text>

                {/* Node circle */}
                <circle
                  r={NODE_RADIUS}
                  fill={config.color}
                  stroke="white"
                  strokeWidth={isSelected ? 4 : 3}
                  filter={isSelected ? "url(#node-glow)" : "url(#node-shadow)"}
                  opacity={0.92}
                />

                {/* Icon */}
                <text
                  textAnchor="middle"
                  dy={6}
                  fontSize={20}
                  style={{ pointerEvents: "none", userSelect: "none" }}
                >
                  {config.icon}
                </text>

                {/* Name label below */}
                <text
                  textAnchor="middle"
                  dy={NODE_RADIUS + 16}
                  fontSize={11}
                  fontWeight={isSelected ? 600 : 400}
                  fill={isSelected ? "#0078D4" : "#333"}
                  style={{
                    pointerEvents: "none",
                    userSelect: "none",
                    paintOrder: "stroke",
                    stroke: "white",
                    strokeWidth: 3,
                    strokeLinejoin: "round",
                  }}
                >
                  {node.entity.entity_type}
                </text>
                <title>
                  {node.type} — {node.entity.id} ({Object.keys(node.entity.properties ?? {}).length}{" "}
                  properties)
                </title>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Zoom controls – bottom right */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          right: 16,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          zIndex: 10,
        }}
      >
        <button
          onClick={handleZoomIn}
          title="Zoom in"
          style={{
            width: 32, height: 32, border: "1px solid #ddd", borderRadius: 6,
            backgroundColor: "white", cursor: "pointer", fontSize: 16, fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
          }}
        >
          +
        </button>
        <button
          onClick={handleZoomOut}
          title="Zoom out"
          style={{
            width: 32, height: 32, border: "1px solid #ddd", borderRadius: 6,
            backgroundColor: "white", cursor: "pointer", fontSize: 16, fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
          }}
        >
          −
        </button>
        <button
          onClick={handleResetView}
          title="Reset view (fit all)"
          style={{
            width: 32, height: 32, border: "1px solid #ddd", borderRadius: 6,
            backgroundColor: "white", cursor: "pointer", fontSize: 11, fontWeight: 600,
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 1px 4px rgba(0,0,0,0.1)", color: "#555",
          }}
        >
          ⊞
        </button>
      </div>

      {/* Legend – bottom left */}
      {presentTypes.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: 16,
            left: 16,
            backgroundColor: "rgba(255,255,255,0.92)",
            border: "1px solid #e0e0e0",
            borderRadius: 8,
            padding: "10px 14px",
            boxShadow: "0 1px 6px rgba(0,0,0,0.08)",
            zIndex: 10,
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 600, color: "#999", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>
            Legend
          </div>
          {presentTypes.map((type) => {
            const cfg = getEntityConfig(type);
            return (
              <div key={type} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                <span
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    backgroundColor: cfg.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 11, color: "#555" }}>
                  {cfg.icon} {cfg.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
