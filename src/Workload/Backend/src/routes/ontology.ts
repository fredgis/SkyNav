import express, { type Request, type Response } from "express";
import { DefaultAzureCredential } from "@azure/identity";

const router = express.Router();

// Auth middleware applied in index.ts — do NOT duplicate here

function getOntologyConfig() {
  return {
    apiUrl: process.env.SKYNAV_ONTOLOGY_API_URL ?? "",
    name: process.env.SKYNAV_ONTOLOGY_NAME ?? "skynav",
  };
}

// --- Managed Identity token acquisition (fallback when frontend has no real token) ---

const credential = new DefaultAzureCredential();

/**
 * Get a valid Fabric API token. Prefers the user's forwarded token;
 * falls back to Managed Identity if the forwarded token is a stub.
 */
async function getUpstreamToken(req: Request): Promise<string | null> {
  const forwarded = req.fabricContext?.token;
  // Real tokens are long JWTs; the dev stub is "dev-token"
  if (forwarded && forwarded.length > 50) return forwarded;

  try {
    // Use the Power BI API scope — required for Fabric IQ / Ontology APIs
    const result = await credential.getToken("https://analysis.windows.net/powerbi/api/.default");
    return result?.token ?? null;
  } catch (err) {
    console.warn("[ontology] Failed to acquire Managed Identity token:", err);
    return null;
  }
}

/**
 * Build the upstream Fabric IQ URL.
 *
 * SKYNAV_ONTOLOGY_API_URL can be in two formats:
 *   - Workspace-level:  https://api.fabric.microsoft.com/v1/workspaces/{wsId}
 *   - Item-level:       https://api.fabric.microsoft.com/v1/workspaces/{wsId}/items/{itemId}
 *   - Ontology-level:   https://api.fabric.microsoft.com/v1/workspaces/{wsId}/ontologies/{ontologyId}
 *
 * The official Fabric API uses:  /v1/workspaces/{wsId}/ontologies/{ontologyId}/{action}
 *
 * This function normalizes the base URL so callers can just append /entities etc.
 */
function getOntologyBaseUrl(): string {
  const { apiUrl, name } = getOntologyConfig();

  // If URL already ends with /ontologies/{id}, use it directly
  if (/\/ontologies\/[^/]+\/?$/.test(apiUrl)) {
    return apiUrl.replace(/\/+$/, "");
  }

  // If URL ends with /items/{id}, replace /items/ with /ontologies/
  const itemsMatch = apiUrl.match(/^(.+)\/items\/([^/]+)\/?$/);
  if (itemsMatch) {
    console.warn(
      `[ontology] SKYNAV_ONTOLOGY_API_URL uses /items/ format — auto-correcting to /ontologies/. ` +
      `Consider updating the env var to use /ontologies/${itemsMatch[2]} directly.`
    );
    return `${itemsMatch[1]}/ontologies/${itemsMatch[2]}`;
  }

  // Workspace-level URL — append /ontologies/{name}
  return `${apiUrl.replace(/\/+$/, "")}/ontologies/${name}`;
}

// --- Input validation helpers ---

const VALID_ENTITY_TYPES = [
  "Balloon",
  "Pilot",
  "Flight",
  "Site",
  "RestrictedZone",
  "WeatherWindow",
] as const;

const ENTITY_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function isValidEntityType(value: string): value is (typeof VALID_ENTITY_TYPES)[number] {
  return (VALID_ENTITY_TYPES as readonly string[]).includes(value);
}

function isValidEntityId(value: string): boolean {
  return ENTITY_ID_PATTERN.test(value);
}

/** Sanitize downstream error — never forward raw Fabric IQ error bodies to clients. */
function sanitizeUpstreamError(status: number, context: string): string {
  if (process.env.NODE_ENV === "development") return context;
  return `Upstream ${context} returned HTTP ${status}`;
}

// GET /api/ontology/entities?type={type}
router.get("/entities", async (req: Request, res: Response): Promise<void> => {
  try {
    const entityType = req.query.type as string | undefined;

    if (entityType !== undefined && !isValidEntityType(entityType)) {
      res.status(400).json({
        error: "Bad request",
        message: `Invalid entity type "${entityType}". Must be one of: ${VALID_ENTITY_TYPES.join(", ")}`,
      });
      return;
    }

    const token = await getUpstreamToken(req);
    if (!token) {
      res.status(401).json({ error: "Unauthorized", message: "No valid token available (frontend or Managed Identity)" });
      return;
    }

    const base = getOntologyBaseUrl();
    const url = entityType
      ? `${base}/entities?type=${entityType}`
      : `${base}/entities`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: "Failed to fetch entities",
        message: sanitizeUpstreamError(response.status, "entities"),
      });
      return;
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// GET /api/ontology/entities/:entityType/:entityId
router.get(
  "/entities/:entityType/:entityId",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { entityType, entityId } = req.params;

      if (!entityType || !isValidEntityType(entityType)) {
        res.status(400).json({
          error: "Bad request",
          message: `Invalid entity type "${entityType ?? ""}". Must be one of: ${VALID_ENTITY_TYPES.join(", ")}`,
        });
        return;
      }

      if (!entityId || !isValidEntityId(entityId)) {
        res.status(400).json({
          error: "Bad request",
          message:
            "Invalid entity ID. Must contain only alphanumeric characters, hyphens, and underscores.",
        });
        return;
      }

      const token = await getUpstreamToken(req);
      if (!token) {
        res.status(401).json({ error: "Unauthorized", message: "No valid token available (frontend or Managed Identity)" });
        return;
      }

      const base = getOntologyBaseUrl();
      const url = `${base}/entities/${entityType}/${entityId}`;

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        res.status(response.status).json({
          error: "Failed to fetch entity",
          message: sanitizeUpstreamError(response.status, "entity"),
        });
        return;
      }

      const data = await response.json();
      res.json(data);
    } catch (error) {
      res.status(500).json({
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// GET /api/ontology/relationships
router.get("/relationships", async (req: Request, res: Response): Promise<void> => {
  try {
    const token = await getUpstreamToken(req);
    if (!token) {
      res.status(401).json({ error: "Unauthorized", message: "No valid token available (frontend or Managed Identity)" });
      return;
    }

    const base = getOntologyBaseUrl();
    const url = `${base}/relationships`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: "Failed to fetch relationships",
        message: sanitizeUpstreamError(response.status, "relationships"),
      });
      return;
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// GET /api/ontology/search?q={query}
router.get("/search", async (req: Request, res: Response): Promise<void> => {
  try {
    const query = req.query.q as string | undefined;
    const token = await getUpstreamToken(req);
    if (!token) {
      res.status(401).json({ error: "Unauthorized", message: "No valid token available (frontend or Managed Identity)" });
      return;
    }

    if (!query) {
      res.status(400).json({
        error: "Bad request",
        message: "Missing query parameter 'q'",
      });
      return;
    }

    const base = getOntologyBaseUrl();
    const url = `${base}/search?q=${encodeURIComponent(query)}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: "Failed to search entities",
        message: sanitizeUpstreamError(response.status, "search"),
      });
      return;
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

export { router as ontologyRouter };
