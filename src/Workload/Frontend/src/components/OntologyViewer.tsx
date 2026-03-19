import React, { useEffect, useState, useMemo, useCallback } from "react";
import type { OntologyEntity, OntologyRelationship } from "@/lib/types";
import { OntologyGraph } from "./OntologyGraph";
import { OntologyDetail } from "./OntologyDetail";
import { OntologySearch } from "./OntologySearch";
import { fetchEntities, fetchRelationships, setOntologyToken } from "@/services/ontology-api";
import { getFabricToken } from "@/lib/auth-helper";
import { useWorkloadClient } from "@/context/WorkloadContext";
import { Spinner, Button } from "@fluentui/react-components";

interface OntologyViewerProps {
  visible: boolean;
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

export function getEntityConfig(type: string): { icon: string; color: string; label: string } {
  if (KNOWN_ENTITY_CONFIG[type]) return KNOWN_ENTITY_CONFIG[type];
  const hash = Array.from(type).reduce((h, c) => h + c.charCodeAt(0), 0);
  return {
    icon: "📦",
    color: FALLBACK_COLORS[hash % FALLBACK_COLORS.length] ?? "#6366F1",
    label: type.replace(/([a-z])([A-Z])/g, "$1 $2"),
  };
}

export function OntologyViewer({ visible }: OntologyViewerProps): React.JSX.Element | null {
  const [entities, setEntities] = useState<OntologyEntity[]>([]);
  const [relationships, setRelationships] = useState<OntologyRelationship[]>([]);
  const [selectedEntity, setSelectedEntity] = useState<OntologyEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ontologyName, setOntologyName] = useState("SkyNav");

  // Dynamic entity types from data
  const allEntityTypes = useMemo(() => {
    const types = Array.from(new Set(entities.map(e => e.entity_type)));
    return types.sort();
  }, [entities]);

  const [visibleTypes, setVisibleTypes] = useState<Set<string>>(new Set());

  // Always call the hook (React rules) — may be null outside WorkloadProvider
  const workloadClient = useWorkloadClient();

  useEffect(() => {
    if (!visible) return;

    async function loadOntology(): Promise<void> {
      setLoading(true);
      setError(null);

      // Acquire the user's Fabric token for upstream API calls
      const token = await getFabricToken(workloadClient);
      setOntologyToken(token);

      const [entitiesResult, relationshipsResult] = await Promise.all([
        fetchEntities(),
        fetchRelationships(),
      ]);

      if ("error" in entitiesResult) {
        setError(`Failed to load entities: ${entitiesResult.message}`);
        setLoading(false);
        return;
      }

      if ("error" in relationshipsResult) {
        setError(`Failed to load relationships: ${relationshipsResult.message}`);
        setLoading(false);
        return;
      }

      setEntities(entitiesResult);
      setRelationships(relationshipsResult);
      // Show all types by default
      setVisibleTypes(new Set(entitiesResult.map(e => e.entity_type)));
      setLoading(false);

      const envOntologyName = import.meta.env.VITE_SKYNAV_ONTOLOGY_NAME;
      if (envOntologyName) {
        setOntologyName(envOntologyName);
      }
    }

    loadOntology();
  }, [visible]);

  // Entity type counts
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const type of allEntityTypes) counts[type] = 0;
    for (const e of entities) counts[e.entity_type] = (counts[e.entity_type] || 0) + 1;
    return counts;
  }, [entities, allEntityTypes]);

  // Filtered entities based on visible types
  const filteredEntities = useMemo(
    () => entities.filter((e) => visibleTypes.has(e.entity_type)),
    [entities, visibleTypes]
  );

  const toggleType = useCallback((type: string) => {
    setVisibleTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setVisibleTypes(new Set(allEntityTypes));
  }, [allEntityTypes]);

  const allVisible = visibleTypes.size === allEntityTypes.length;

  const handleSelectEntity = useCallback((entity: OntologyEntity) => {
    setSelectedEntity(entity);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedEntity(null);
  }, []);

  const handleNavigateToEntity = useCallback((entity: OntologyEntity) => {
    // Ensure the target entity's type is visible
    setVisibleTypes((prev) => {
      if (prev.has(entity.entity_type)) return prev;
      const next = new Set(prev);
      next.add(entity.entity_type);
      return next;
    });
    setSelectedEntity(entity);
  }, []);

  if (!visible) return null;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#f5f5f5",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "16px 24px",
          backgroundColor: "white",
          borderBottom: "1px solid #e0e0e0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>
          Fabric IQ Ontology: {ontologyName}
        </h1>
        <OntologySearch entities={entities} onSelect={handleSelectEntity} />
      </div>

      {/* Filter Toolbar */}
      {!loading && !error && entities.length > 0 && (
        <div
          style={{
            padding: "8px 24px",
            backgroundColor: "white",
            borderBottom: "1px solid #e8e8e8",
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {allEntityTypes.map((type) => {
            const cfg = getEntityConfig(type);
            const active = visibleTypes.has(type);
            const count = typeCounts[type] || 0;
            return (
              <button
                key={type}
                onClick={() => toggleType(type)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "5px 12px",
                  borderRadius: 16,
                  border: active ? `1.5px solid ${cfg.color}` : "1.5px solid #ccc",
                  backgroundColor: active ? cfg.color : "transparent",
                  color: active ? "white" : "#666",
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: 500,
                  transition: "all 0.15s ease",
                  whiteSpace: "nowrap",
                }}
              >
                <span>{cfg.icon}</span>
                <span>{cfg.label}</span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    opacity: 0.85,
                    marginLeft: 2,
                  }}
                >
                  ({count})
                </span>
              </button>
            );
          })}
          {!allVisible && (
            <Button
              appearance="subtle"
              size="small"
              onClick={resetFilters}
              style={{ fontSize: 12, marginLeft: 4 }}
            >
              Reset
            </Button>
          )}
        </div>
      )}

      {/* Main content */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        {loading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
            }}
          >
            <Spinner label="Loading ontology..." />
          </div>
        )}

        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              color: "#EF4444",
              fontSize: "14px",
            }}
          >
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                bottom: 0,
                right: selectedEntity ? "380px" : 0,
                transition: "right 0.3s ease-out",
              }}
            >
              <OntologyGraph
                entities={filteredEntities}
                relationships={relationships}
                selectedEntityId={
                  selectedEntity
                    ? `${selectedEntity.entity_type}-${selectedEntity.id}`
                    : null
                }
                onSelect={handleSelectEntity}
              />
            </div>
            <OntologyDetail
              entity={selectedEntity}
              entities={entities}
              onClose={handleCloseDetail}
              onNavigateToEntity={handleNavigateToEntity}
            />
          </>
        )}
      </div>
    </div>
  );
}
