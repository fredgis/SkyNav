export interface BackendConfig {
  readonly port: number;
  readonly eventhouseClusterUrl: string;
  readonly eventhouseDatabase: string;
  readonly ontologyApiUrl: string;
  readonly ontologyName: string;
  readonly aadClientId: string;
  readonly aadTenantId: string;
}

export function loadConfig(): BackendConfig {
  return {
    port: Number(process.env.PORT ?? 5002),
    eventhouseClusterUrl: requireEnv("SKYNAV_EVENTHOUSE_CLUSTER_URL"),
    eventhouseDatabase: requireEnv("SKYNAV_EVENTHOUSE_DATABASE"),
    ontologyApiUrl: requireEnv("SKYNAV_ONTOLOGY_API_URL"),
    ontologyName: requireEnv("SKYNAV_ONTOLOGY_NAME"),
    aadClientId: requireEnv("SKYNAV_AAD_CLIENT_ID"),
    aadTenantId: requireEnv("SKYNAV_AAD_TENANT_ID"),
  };
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
