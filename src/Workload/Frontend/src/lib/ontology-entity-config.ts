export interface EntityConfig {
  icon: string;
  color: string;
  label: string;
}

const KNOWN_ENTITY_CONFIG: Record<string, EntityConfig> = {
  Balloon: { icon: "🎈", color: "#0078D4", label: "Balloon" },
  Pilot: { icon: "👨‍✈️", color: "#10B981", label: "Pilot" },
  Flight: { icon: "✈️", color: "#F59E0B", label: "Flight" },
  Site: { icon: "📍", color: "#8B5CF6", label: "Site" },
  RestrictedZone: { icon: "🚫", color: "#EF4444", label: "Restricted Zone" },
  WeatherWindow: { icon: "🌤️", color: "#06B6D4", label: "Weather Window" },
  PilotBalloonCertification: { icon: "📜", color: "#F97316", label: "Certification" },
  Unknown: { icon: "📦", color: "#6366F1", label: "Unknown" },
};

const FALLBACK_COLORS = ["#6366F1", "#EC4899", "#14B8A6", "#84CC16", "#A855F7", "#F43F5E"];

export function normalizeEntityType(type: unknown): string {
  return typeof type === "string" && type.trim().length > 0 ? type.trim() : "Unknown";
}

export function getEntityConfig(type: unknown): EntityConfig {
  const safeType = normalizeEntityType(type);
  const knownConfig = KNOWN_ENTITY_CONFIG[safeType];
  if (knownConfig) {
    return knownConfig;
  }

  const hash = Array.from(safeType).reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return {
    icon: "📦",
    color: FALLBACK_COLORS[hash % FALLBACK_COLORS.length] ?? "#6366F1",
    label: safeType.replace(/([a-z])([A-Z])/g, "$1 $2"),
  };
}
