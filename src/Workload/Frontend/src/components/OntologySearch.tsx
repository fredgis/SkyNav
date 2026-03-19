import React, { useState, useMemo, useRef, useEffect } from "react";
import type { OntologyEntity } from "@/lib/types";
import { SearchBox } from "@fluentui/react-components";

interface OntologySearchProps {
  entities: OntologyEntity[];
  onSelect: (entity: OntologyEntity) => void;
}

const entityConfig: Record<OntologyEntity["entity_type"], { icon: string; color: string }> = {
  Balloon: { icon: "🎈", color: "#0078D4" },
  Pilot: { icon: "👨‍✈️", color: "#10B981" },
  Flight: { icon: "✈️", color: "#F59E0B" },
  Site: { icon: "📍", color: "#8B5CF6" },
  RestrictedZone: { icon: "🚫", color: "#EF4444" },
  WeatherWindow: { icon: "🌤️", color: "#06B6D4" },
};

const MAX_RESULTS = 10;

export function OntologySearch({
  entities,
  onSelect,
}: OntologySearchProps): React.JSX.Element {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredEntities = useMemo(() => {
    if (!query.trim()) return [];

    const lowerQuery = query.toLowerCase();
    return entities
      .filter((entity) => {
        const idMatch = entity.id.toLowerCase().includes(lowerQuery);
        const typeMatch = entity.entity_type.toLowerCase().includes(lowerQuery);
        const propsMatch = Object.values(entity.properties).some((value) =>
          String(value).toLowerCase().includes(lowerQuery)
        );
        return idMatch || typeMatch || propsMatch;
      })
      .slice(0, MAX_RESULTS);
  }, [query, entities]);

  const handleQueryChange = (_: unknown, data: { value: string }): void => {
    setQuery(data.value);
    setIsOpen(data.value.trim().length > 0);
  };

  const handleSelect = (entity: OntologyEntity): void => {
    onSelect(entity);
    setQuery("");
    setIsOpen(false);
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} style={{ position: "relative", width: "300px" }}>
      <SearchBox
        value={query}
        onChange={handleQueryChange}
        placeholder="Type to search..."
        size="medium"
      />
      {isOpen && filteredEntities.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            backgroundColor: "white",
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            borderRadius: "6px",
            marginTop: "4px",
            maxHeight: "360px",
            overflowY: "auto",
            zIndex: 1000,
            border: "1px solid #e0e0e0",
          }}
        >
          {filteredEntities.map((entity) => {
            const cfg = entityConfig[entity.entity_type];
            return (
              <button
                key={`${entity.entity_type}-${entity.id}`}
                onClick={() => handleSelect(entity)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  width: "100%",
                  padding: "8px 12px",
                  border: "none",
                  backgroundColor: "transparent",
                  cursor: "pointer",
                  textAlign: "left",
                  borderBottom: "1px solid #f3f3f3",
                  transition: "background-color 0.1s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "#f5f5f5"; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    backgroundColor: cfg.color + "18",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 14,
                    flexShrink: 0,
                  }}
                >
                  {cfg.icon}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 500,
                      fontSize: "13px",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {entity.id}
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      color: cfg.color,
                      fontWeight: 500,
                    }}
                  >
                    {entity.entity_type}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
