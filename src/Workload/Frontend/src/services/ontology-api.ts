import type { OntologyEntity, OntologyRelationship } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/api-config";
import { authHeaders } from "@/lib/auth-helper";
import { normalizeEntityType } from "@/lib/ontology-entity-config";
import { TTLCache } from "@shared/ttl-cache";

interface ApiError {
  error: string;
  message: string;
}

const cache = new TTLCache<string, unknown>({ ttlMs: 5 * 60 * 1000, maxSize: 200 });

// Token is set from the component that calls these functions
let _currentToken: string | undefined;

/** Set the Fabric access token for all subsequent API calls. */
export function setOntologyToken(token: string | undefined): void {
  _currentToken = token;
}

async function fetchJson<T>(url: string): Promise<T | ApiError> {
  try {
    const response = await fetch(url, {
      headers: authHeaders(_currentToken),
    });
    if (!response.ok) {
      return {
        error: "HTTP_ERROR",
        message: `HTTP ${response.status}: ${response.statusText}`,
      };
    }
    return await response.json();
  } catch (error) {
    return {
      error: "NETWORK_ERROR",
      message: error instanceof Error ? error.message : "Unknown network error",
    };
  }
}

function isApiError(result: unknown): result is ApiError {
  return (
    typeof result === "object" &&
    result !== null &&
    "error" in result &&
    "message" in result
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeEntity(input: unknown): OntologyEntity {
  const entity = isRecord(input) ? input : {};
  const properties = isRecord(entity.properties) ? entity.properties : {};
  const rawRelationships = isRecord(entity.relationships) ? entity.relationships : {};
  const relationships = Object.fromEntries(
    Object.entries(rawRelationships).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        : typeof value === "string" && value.trim().length > 0
          ? [value]
          : [],
    ])
  );

  return {
    entity_type: normalizeEntityType(entity.entity_type),
    id:
      typeof entity.id === "string" && entity.id.trim().length > 0
        ? entity.id
        : normalizeEntityType(entity.entity_type),
    properties,
    relationships,
  };
}

function normalizeRelationship(input: unknown): OntologyRelationship | null {
  const relationship = isRecord(input) ? input : null;
  if (!relationship) {
    return null;
  }

  const sourceType = normalizeEntityType(relationship.source_type);
  const targetType = normalizeEntityType(relationship.target_type);
  const relationName =
    typeof relationship.relation_name === "string" && relationship.relation_name.trim().length > 0
      ? relationship.relation_name
      : `${sourceType} to ${targetType}`;

  return {
    source_type: sourceType,
    target_type: targetType,
    relation_type:
      relationship.relation_type === "one_to_many" ? "one_to_many" : "many_to_many",
    relation_name: relationName,
  };
}

export async function fetchEntities(): Promise<OntologyEntity[] | ApiError> {
  const cacheKey = "entities";
  const cached = cache.get(cacheKey) as OntologyEntity[] | undefined;
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity[]>(`${getApiBaseUrl()}/api/ontology/entities`);
  if (!isApiError(result)) {
    const normalized = Array.isArray(result) ? result.map(normalizeEntity) : [];
    cache.set(cacheKey, normalized);
    return normalized;
  }
  return result;
}

export async function fetchRelationships(): Promise<
  OntologyRelationship[] | ApiError
> {
  const cacheKey = "relationships";
  const cached = cache.get(cacheKey) as OntologyRelationship[] | undefined;
  if (cached) return cached;

  const result = await fetchJson<OntologyRelationship[]>(
    `${getApiBaseUrl()}/api/ontology/relationships`
  );
  if (!isApiError(result)) {
    const normalized = Array.isArray(result)
      ? result
          .map(normalizeRelationship)
          .filter((relationship): relationship is OntologyRelationship => relationship !== null)
      : [];
    cache.set(cacheKey, normalized);
    return normalized;
  }
  return result;
}

export async function fetchEntityDetail(
  entityType: string,
  entityId: string
): Promise<OntologyEntity | ApiError> {
  const cacheKey = `entity:${entityType}:${entityId}`;
  const cached = cache.get(cacheKey) as OntologyEntity | undefined;
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity>(
    `${getApiBaseUrl()}/api/ontology/entities/${entityType}/${entityId}`
  );
  if (!isApiError(result)) {
    const normalized = normalizeEntity(result);
    cache.set(cacheKey, normalized);
    return normalized;
  }
  return result;
}

export async function searchEntities(
  query: string
): Promise<OntologyEntity[] | ApiError> {
  if (!query.trim()) {
    return [];
  }

  const cacheKey = `search:${query}`;
  const cached = cache.get(cacheKey) as OntologyEntity[] | undefined;
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity[]>(
    `${getApiBaseUrl()}/api/ontology/entities/search?q=${encodeURIComponent(query)}`
  );
  if (!isApiError(result)) {
    const normalized = Array.isArray(result) ? result.map(normalizeEntity) : [];
    cache.set(cacheKey, normalized);
    return normalized;
  }
  return result;
}

export function clearCache(): void {
  cache.clear();
}
