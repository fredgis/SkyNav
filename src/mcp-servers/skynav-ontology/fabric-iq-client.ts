import { DefaultAzureCredential } from "@azure/identity";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

export class FabricIqClient {
  private apiUrl: string;
  private ontologyName: string;
  private cache = new Map<string, CacheEntry<unknown>>();
  private readonly TTL_MS = 5 * 60 * 1000; // 5 minutes
  private credential: DefaultAzureCredential;

  constructor(apiUrl: string, ontologyName: string) {
    this.apiUrl = apiUrl;
    this.ontologyName = ontologyName;
    this.credential = new DefaultAzureCredential();
  }

  private async getAccessToken(): Promise<string> {
    const tokenResponse = await this.credential.getToken(
      "https://analysis.windows.net/powerbi/api/.default"
    );
    return tokenResponse.token;
  }

  private getCacheKey(endpoint: string): string {
    return `${this.ontologyName}:${endpoint}`;
  }

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (entry && entry.expiresAt > Date.now()) {
      return entry.data;
    }
    this.cache.delete(key);
    return null;
  }

  private setCache<T>(key: string, data: T): void {
    this.cache.set(key, {
      data,
      expiresAt: Date.now() + this.TTL_MS,
    });
  }

  async getEntities(entityType?: string): Promise<unknown[]> {
    const cacheKey = this.getCacheKey(`entities:${entityType ?? "all"}`);
    const cached = this.getCached<unknown[]>(cacheKey);
    if (cached) return cached;

    const token = await this.getAccessToken();
    const url = entityType
      ? `${this.apiUrl}/ontologies/${this.ontologyName}/entities?type=${entityType}`
      : `${this.apiUrl}/ontologies/${this.ontologyName}/entities`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`Failed to get entities: ${response.statusText}`);
    }

    const data = (await response.json()) as unknown[];
    this.setCache(cacheKey, data);
    return data;
  }

  async getEntityDetail(entityType: string, entityId: string): Promise<unknown> {
    const cacheKey = this.getCacheKey(`entity:${entityType}:${entityId}`);
    const cached = this.getCached<unknown>(cacheKey);
    if (cached) return cached;

    const token = await this.getAccessToken();
    const url = `${this.apiUrl}/ontologies/${this.ontologyName}/entities/${entityType}/${entityId}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`Failed to get entity detail: ${response.statusText}`);
    }

    const data = await response.json();
    this.setCache(cacheKey, data);
    return data;
  }

  async getRelationships(sourceType?: string, targetType?: string): Promise<unknown[]> {
    const cacheKey = this.getCacheKey(
      `relationships:${sourceType ?? ""}:${targetType ?? ""}`
    );
    const cached = this.getCached<unknown[]>(cacheKey);
    if (cached) return cached;

    const token = await this.getAccessToken();
    const params = new URLSearchParams();
    if (sourceType) params.append("source_type", sourceType);
    if (targetType) params.append("target_type", targetType);

    const url = `${this.apiUrl}/ontologies/${this.ontologyName}/relationships?${params.toString()}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`Failed to get relationships: ${response.statusText}`);
    }

    const data = (await response.json()) as unknown[];
    this.setCache(cacheKey, data);
    return data;
  }

  async searchEntities(query: string, entityType?: string): Promise<unknown[]> {
    const token = await this.getAccessToken();
    const params = new URLSearchParams({ q: query });
    if (entityType) params.append("type", entityType);

    const url = `${this.apiUrl}/ontologies/${this.ontologyName}/search?${params.toString()}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`Failed to search entities: ${response.statusText}`);
    }

    return (await response.json()) as unknown[];
  }
}
