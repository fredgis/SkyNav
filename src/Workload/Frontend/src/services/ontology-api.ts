import type { OntologyEntity, OntologyRelationship } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/api-config";
import { authHeaders } from "@/lib/auth-helper";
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

export async function fetchEntities(): Promise<OntologyEntity[] | ApiError> {
  const cacheKey = "entities";
  const cached = cache.get(cacheKey) as OntologyEntity[] | undefined;
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity[]>(`${getApiBaseUrl()}/api/ontology/entities`);
  if (!isApiError(result)) {
    cache.set(cacheKey, result);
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
    cache.set(cacheKey, result);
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
    cache.set(cacheKey, result);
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
    cache.set(cacheKey, result);
  }
  return result;
}

export function clearCache(): void {
  cache.clear();
}
