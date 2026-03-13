import type { OntologyEntity, OntologyRelationship } from "@/lib/types";

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

interface ApiError {
  error: string;
  message: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;

  const isExpired = Date.now() - entry.timestamp > CACHE_TTL_MS;
  if (isExpired) {
    cache.delete(key);
    return null;
  }

  return entry.data;
}

function setCache<T>(key: string, data: T): void {
  cache.set(key, { data, timestamp: Date.now() });
}

async function fetchJson<T>(url: string): Promise<T | ApiError> {
  try {
    const response = await fetch(url);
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
  const cached = getCached<OntologyEntity[]>(cacheKey);
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity[]>("/api/ontology/entities");
  if (!isApiError(result)) {
    setCache(cacheKey, result);
  }
  return result;
}

export async function fetchRelationships(): Promise<
  OntologyRelationship[] | ApiError
> {
  const cacheKey = "relationships";
  const cached = getCached<OntologyRelationship[]>(cacheKey);
  if (cached) return cached;

  const result = await fetchJson<OntologyRelationship[]>(
    "/api/ontology/relationships"
  );
  if (!isApiError(result)) {
    setCache(cacheKey, result);
  }
  return result;
}

export async function fetchEntityDetail(
  entityType: string,
  entityId: string
): Promise<OntologyEntity | ApiError> {
  const cacheKey = `entity:${entityType}:${entityId}`;
  const cached = getCached<OntologyEntity>(cacheKey);
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity>(
    `/api/ontology/entities/${entityType}/${entityId}`
  );
  if (!isApiError(result)) {
    setCache(cacheKey, result);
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
  const cached = getCached<OntologyEntity[]>(cacheKey);
  if (cached) return cached;

  const result = await fetchJson<OntologyEntity[]>(
    `/api/ontology/entities/search?q=${encodeURIComponent(query)}`
  );
  if (!isApiError(result)) {
    setCache(cacheKey, result);
  }
  return result;
}

export function clearCache(): void {
  cache.clear();
}
