import React, { useEffect, useState } from "react";
import type { OntologyEntity, OntologyRelationship } from "@/lib/types";
import { OntologyGraph } from "./OntologyGraph";
import { OntologyDetail } from "./OntologyDetail";
import { OntologySearch } from "./OntologySearch";
import { fetchEntities, fetchRelationships, setOntologyToken } from "@/services/ontology-api";
import { getFabricToken } from "@/lib/auth-helper";
import { useWorkloadClient } from "@/context/WorkloadContext";
import { Spinner } from "@fluentui/react-components";

interface OntologyViewerProps {
  visible: boolean;
}

export function OntologyViewer({ visible }: OntologyViewerProps): React.JSX.Element | null {
  const [entities, setEntities] = useState<OntologyEntity[]>([]);
  const [relationships, setRelationships] = useState<OntologyRelationship[]>([]);
  const [selectedEntity, setSelectedEntity] = useState<OntologyEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ontologyName, setOntologyName] = useState("SkyNav");

  let workloadClient: ReturnType<typeof useWorkloadClient> | null = null;
  try {
    workloadClient = useWorkloadClient();
  } catch {
    // Outside WorkloadProvider (e.g., local dev) — token will be undefined
  }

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
      setLoading(false);

      const envOntologyName = import.meta.env.VITE_SKYNAV_ONTOLOGY_NAME;
      if (envOntologyName) {
        setOntologyName(envOntologyName);
      }
    }

    loadOntology();
  }, [visible]);

  const handleSelectEntity = (entity: OntologyEntity): void => {
    setSelectedEntity(entity);
  };

  const handleCloseDetail = (): void => {
    setSelectedEntity(null);
  };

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
                right: selectedEntity ? "320px" : 0,
                transition: "right 0.3s ease-out",
              }}
            >
              <OntologyGraph
                entities={entities}
                relationships={relationships}
                selectedEntityId={
                  selectedEntity
                    ? `${selectedEntity.entity_type}-${selectedEntity.id}`
                    : null
                }
                onSelect={handleSelectEntity}
              />
            </div>
            <OntologyDetail entity={selectedEntity} onClose={handleCloseDetail} />
          </>
        )}
      </div>
    </div>
  );
}
