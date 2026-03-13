import React, { useState, useMemo } from "react";
import type { OntologyEntity } from "@/lib/types";
import { SearchBox, Menu, MenuItem, MenuList } from "@fluentui/react-components";

interface OntologySearchProps {
  entities: OntologyEntity[];
  onSelect: (entity: OntologyEntity) => void;
}

const entityIcons: Record<OntologyEntity["entity_type"], string> = {
  Balloon: "🎈",
  Pilot: "👨‍✈️",
  Flight: "✈️",
  Site: "📍",
  RestrictedZone: "🚫",
  WeatherWindow: "🌤️",
};

export function OntologySearch({
  entities,
  onSelect,
}: OntologySearchProps): React.JSX.Element {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const filteredEntities = useMemo(() => {
    if (!query.trim()) return [];

    const lowerQuery = query.toLowerCase();
    return entities.filter((entity) => {
      const idMatch = entity.id.toLowerCase().includes(lowerQuery);
      const typeMatch = entity.entity_type.toLowerCase().includes(lowerQuery);
      const propsMatch = Object.values(entity.properties).some((value) =>
        String(value).toLowerCase().includes(lowerQuery)
      );
      return idMatch || typeMatch || propsMatch;
    });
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

  return (
    <div style={{ position: "relative", width: "300px" }}>
      <SearchBox
        value={query}
        onChange={handleQueryChange}
        placeholder="Search entities by name or type..."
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
            boxShadow: "0 4px 8px rgba(0,0,0,0.15)",
            borderRadius: "4px",
            marginTop: "4px",
            maxHeight: "300px",
            overflowY: "auto",
            zIndex: 1000,
          }}
        >
          <Menu>
            <MenuList>
              {filteredEntities.map((entity) => (
                <MenuItem
                  key={`${entity.entity_type}-${entity.id}`}
                  onClick={() => handleSelect(entity)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>{entityIcons[entity.entity_type]}</span>
                    <div>
                      <div style={{ fontWeight: 500, fontSize: "13px" }}>
                        {entity.id}
                      </div>
                      <div style={{ fontSize: "11px", color: "#666" }}>
                        {entity.entity_type}
                      </div>
                    </div>
                  </div>
                </MenuItem>
              ))}
            </MenuList>
          </Menu>
        </div>
      )}
    </div>
  );
}
