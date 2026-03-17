import express, { type Request, type Response } from "express";

const router = express.Router();

// Auth middleware applied in index.ts — do NOT duplicate here

function getOntologyConfig() {
  return {
    apiUrl: process.env.SKYNAV_ONTOLOGY_API_URL ?? "",
    name: process.env.SKYNAV_ONTOLOGY_NAME ?? "skynav",
  };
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

    const token = req.fabricContext?.token;
    if (!token) {
      res.status(401).json({ error: "Unauthorized", message: "Missing Fabric context" });
      return;
    }

    const { apiUrl, name } = getOntologyConfig();
    const url = entityType
      ? `${apiUrl}/ontologies/${name}/entities?type=${entityType}`
      : `${apiUrl}/ontologies/${name}/entities`;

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

      const token = req.fabricContext?.token;
      if (!token) {
        res.status(401).json({ error: "Unauthorized", message: "Missing Fabric context" });
        return;
      }

      const { apiUrl, name } = getOntologyConfig();
      const url = `${apiUrl}/ontologies/${name}/entities/${entityType}/${entityId}`;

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
    const token = req.fabricContext?.token;
    if (!token) {
      res.status(401).json({ error: "Unauthorized", message: "Missing Fabric context" });
      return;
    }

    const { apiUrl, name } = getOntologyConfig();
    const url = `${apiUrl}/ontologies/${name}/relationships`;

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
    const token = req.fabricContext?.token;
    if (!token) {
      res.status(401).json({ error: "Unauthorized", message: "Missing Fabric context" });
      return;
    }

    if (!query) {
      res.status(400).json({
        error: "Bad request",
        message: "Missing query parameter 'q'",
      });
      return;
    }

    const { apiUrl, name } = getOntologyConfig();
    const url = `${apiUrl}/ontologies/${name}/search?q=${encodeURIComponent(query)}`;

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
