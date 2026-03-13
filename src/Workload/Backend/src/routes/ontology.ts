import express, { type Request, type Response } from "express";
import { fabricAuthMiddleware } from "../middleware/fabric-auth.js";

const router = express.Router();

// Apply Fabric auth middleware to all ontology routes
router.use(fabricAuthMiddleware);

const ONTOLOGY_API_URL = process.env.SKYNAV_ONTOLOGY_API_URL ?? "";
const ONTOLOGY_NAME = process.env.SKYNAV_ONTOLOGY_NAME ?? "skynav";

// GET /api/ontology/entities?type={type}
router.get("/entities", async (req: Request, res: Response): Promise<void> => {
  try {
    const entityType = req.query.type as string | undefined;
    const token = req.fabricContext?.token ?? "";

    const url = entityType
      ? `${ONTOLOGY_API_URL}/${ONTOLOGY_NAME}/entities?type=${entityType}`
      : `${ONTOLOGY_API_URL}/${ONTOLOGY_NAME}/entities`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: "Failed to fetch entities",
        message: await response.text(),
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
      const token = req.fabricContext?.token ?? "";

      const url = `${ONTOLOGY_API_URL}/${ONTOLOGY_NAME}/entities/${entityType}/${entityId}`;

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        res.status(response.status).json({
          error: "Failed to fetch entity",
          message: await response.text(),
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
    const token = req.fabricContext?.token ?? "";

    const url = `${ONTOLOGY_API_URL}/${ONTOLOGY_NAME}/relationships`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: "Failed to fetch relationships",
        message: await response.text(),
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
    const token = req.fabricContext?.token ?? "";

    if (!query) {
      res.status(400).json({
        error: "Bad request",
        message: "Missing query parameter 'q'",
      });
      return;
    }

    const url = `${ONTOLOGY_API_URL}/${ONTOLOGY_NAME}/search?q=${encodeURIComponent(query)}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: "Failed to search entities",
        message: await response.text(),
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
