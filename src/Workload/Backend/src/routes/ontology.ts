import express, { type Request, type Response } from "express";
import { DefaultAzureCredential } from "@azure/identity";

// Re-declare frontend-compatible types locally to avoid path alias issues
interface OntologyEntity {
  readonly entity_type: string;
  readonly id: string;
  readonly properties: Record<string, unknown>;
  readonly relationships: Record<string, string[]>;
}

interface OntologyRelationship {
  readonly source_type: string;
  readonly target_type: string;
  readonly relation_type: "one_to_many" | "many_to_many";
  readonly relation_name: string;
}

const router = express.Router();

// ─── Config ───────────────────────────────────────────────────────────────────

function getOntologyConfig() {
  return {
    apiUrl: process.env.SKYNAV_ONTOLOGY_API_URL ?? "",
    name: process.env.SKYNAV_ONTOLOGY_NAME ?? "skynav",
  };
}

// ─── Managed Identity token ──────────────────────────────────────────────────

const credential = new DefaultAzureCredential();

async function getUpstreamToken(req: Request): Promise<string | null> {
  const forwarded = req.fabricContext?.token;
  if (forwarded && forwarded.length > 50) return forwarded;

  try {
    const result = await credential.getToken(
      "https://analysis.windows.net/powerbi/api/.default"
    );
    return result?.token ?? null;
  } catch (err) {
    console.warn("[ontology] Failed to acquire Managed Identity token:", err);
    return null;
  }
}

// ─── URL normalization ───────────────────────────────────────────────────────

/**
 * Normalizes SKYNAV_ONTOLOGY_API_URL to:
 *   https://api.fabric.microsoft.com/v1/workspaces/{wsId}/ontologies/{ontologyId}
 */
function getOntologyBaseUrl(): string {
  const { apiUrl, name } = getOntologyConfig();

  // Already in /ontologies/{id} format
  if (/\/ontologies\/[^/]+\/?$/.test(apiUrl)) {
    return apiUrl.replace(/\/+$/, "");
  }

  // /items/{id} → auto-correct to /ontologies/{id}
  const itemsMatch = apiUrl.match(/^(.+)\/items\/([^/]+)\/?$/);
  if (itemsMatch) {
    console.warn(
      `[ontology] SKYNAV_ONTOLOGY_API_URL uses /items/ format — auto-correcting to /ontologies/.`
    );
    return `${itemsMatch[1]}/ontologies/${itemsMatch[2]}`;
  }

  // Workspace-level → append /ontologies/{name}
  return `${apiUrl.replace(/\/+$/, "")}/ontologies/${name}`;
}

// ─── Fabric getDefinition (LRO) ─────────────────────────────────────────────

interface DefinitionPart {
  path: string;
  payload: string;
  payloadType: string;
}

interface FabricEntityType {
  id: string;
  name: string;
  namespace: string;
  properties: Array<{ id: string; name: string; valueType: string }>;
  timeseriesProperties?: Array<{ id: string; name: string; valueType: string }>;
  entityIdParts?: string[];
  displayNamePropertyId?: string;
}

interface FabricRelationshipType {
  id: string;
  name: string;
  namespace: string;
  source: { entityTypeId: string };
  target: { entityTypeId: string };
}

interface ParsedOntology {
  entities: OntologyEntity[];
  relationships: OntologyRelationship[];
}

// Simple TTL cache (avoids cross-package import)
let cachedDefinition: { data: ParsedOntology; expiresAt: number } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function decodeBase64(payload: string): string {
  return Buffer.from(payload, "base64").toString("utf-8");
}

/**
 * Calls POST .../getDefinition (LRO), polls until complete,
 * decodes base64 parts, transforms into frontend-compatible types.
 */
async function fetchOntologyDefinition(
  token: string
): Promise<ParsedOntology> {
  if (cachedDefinition && Date.now() < cachedDefinition.expiresAt) {
    return cachedDefinition.data;
  }

  const baseUrl = getOntologyBaseUrl();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  console.log(`[ontology] Calling POST ${baseUrl}/getDefinition`);

  // Step 1: Initiate the LRO
  const initResp = await fetch(`${baseUrl}/getDefinition`, {
    method: "POST",
    headers,
  });

  let parts: DefinitionPart[];

  if (initResp.status === 200) {
    const body = (await initResp.json()) as {
      definition: { parts: DefinitionPart[] };
    };
    parts = body.definition.parts;
  } else if (initResp.status === 202) {
    const operationId = initResp.headers.get("x-ms-operation-id");
    if (!operationId) {
      throw new Error("getDefinition returned 202 but no x-ms-operation-id header");
    }

    // The Location header may redirect to a different cluster
    const locationHeader = initResp.headers.get("location");
    const operationBase = locationHeader
      ? locationHeader.replace(/\/v1\/operations\/.*$/, "")
      : "https://api.fabric.microsoft.com";

    console.log(`[ontology] LRO started: ${operationId}, polling...`);

    // Poll with backoff (max ~60s)
    let resultData: { definition: { parts: DefinitionPart[] } } | null = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const waitMs = attempt < 3 ? 3000 : 5000;
      await new Promise((r) => setTimeout(r, waitMs));

      const pollResp = await fetch(
        `${operationBase}/v1/operations/${operationId}`,
        { headers }
      );
      if (!pollResp.ok) continue;

      const opStatus = (await pollResp.json()) as { status: string };
      if (opStatus.status === "Succeeded") {
        const resultResp = await fetch(
          `${operationBase}/v1/operations/${operationId}/result`,
          { headers }
        );
        if (resultResp.ok) {
          resultData = (await resultResp.json()) as {
            definition: { parts: DefinitionPart[] };
          };
        }
        break;
      } else if (opStatus.status === "Failed") {
        throw new Error("getDefinition operation failed");
      }
    }

    if (!resultData) {
      throw new Error("getDefinition LRO timed out after polling");
    }
    parts = resultData.definition.parts;
  } else {
    const body = await initResp.text().catch(() => "");
    throw new Error(
      `getDefinition returned HTTP ${initResp.status}: ${body.substring(0, 200)}`
    );
  }

  console.log(`[ontology] Got ${parts.length} definition parts, parsing...`);

  // Step 2: Parse entity types and relationship types from base64 parts
  const entityTypeMap = new Map<string, FabricEntityType>();
  const fabricRelTypes: FabricRelationshipType[] = [];

  for (const part of parts) {
    if (
      part.path.startsWith("EntityTypes/") &&
      part.path.endsWith("/definition.json")
    ) {
      try {
        const et = JSON.parse(decodeBase64(part.payload)) as FabricEntityType;
        entityTypeMap.set(et.id, et);
      } catch {
        /* skip malformed */
      }
    }
    if (
      part.path.startsWith("RelationshipTypes/") &&
      part.path.endsWith("/definition.json")
    ) {
      try {
        const rt = JSON.parse(
          decodeBase64(part.payload)
        ) as FabricRelationshipType;
        fabricRelTypes.push(rt);
      } catch {
        /* skip malformed */
      }
    }
  }

  // Step 3: Transform to frontend types
  const entityIdToName = new Map<string, string>();
  for (const [id, et] of entityTypeMap) {
    entityIdToName.set(id, et.name);
  }

  // Build relationship lookup per entity type
  const relsByEntityId = new Map<string, Record<string, string[]>>();
  for (const rt of fabricRelTypes) {
    const targetName =
      entityIdToName.get(rt.target.entityTypeId) ?? rt.target.entityTypeId;
    const sourceName =
      entityIdToName.get(rt.source.entityTypeId) ?? rt.source.entityTypeId;

    // Forward: source → target
    if (!relsByEntityId.has(rt.source.entityTypeId))
      relsByEntityId.set(rt.source.entityTypeId, {});
    const srcRels = relsByEntityId.get(rt.source.entityTypeId)!;
    const srcArr = srcRels[rt.name] ?? [];
    srcArr.push(targetName);
    srcRels[rt.name] = srcArr;

    // Reverse: target ← source
    if (!relsByEntityId.has(rt.target.entityTypeId))
      relsByEntityId.set(rt.target.entityTypeId, {});
    const tgtRels = relsByEntityId.get(rt.target.entityTypeId)!;
    const reverseName = `${rt.name}_reverse`;
    const tgtArr = tgtRels[reverseName] ?? [];
    tgtArr.push(sourceName);
    tgtRels[reverseName] = tgtArr;
  }

  const entities: OntologyEntity[] = [];
  for (const [id, et] of entityTypeMap) {
    const allProps: Record<string, unknown> = {};
    for (const p of et.properties ?? []) {
      allProps[p.name] = { type: p.valueType, id: p.id };
    }
    for (const tp of et.timeseriesProperties ?? []) {
      allProps[`[ts] ${tp.name}`] = {
        type: tp.valueType,
        id: tp.id,
        timeseries: true,
      };
    }

    entities.push({
      entity_type: et.name as OntologyEntity["entity_type"],
      id: et.id,
      properties: allProps,
      relationships: relsByEntityId.get(id) ?? {},
    });
  }

  const relationships: OntologyRelationship[] = fabricRelTypes.map((rt) => ({
    source_type:
      entityIdToName.get(rt.source.entityTypeId) ?? rt.source.entityTypeId,
    target_type:
      entityIdToName.get(rt.target.entityTypeId) ?? rt.target.entityTypeId,
    relation_type: "one_to_many" as const,
    relation_name: rt.name,
  }));

  console.log(
    `[ontology] Parsed ${entities.length} entity types, ${relationships.length} relationship types`
  );

  const result = { entities, relationships };
  cachedDefinition = { data: result, expiresAt: Date.now() + CACHE_TTL_MS };
  return result;
}

// ─── Routes ──────────────────────────────────────────────────────────────────

// GET /api/ontology/entities?type={type}
router.get("/entities", async (req: Request, res: Response): Promise<void> => {
  try {
    const entityType = req.query.type as string | undefined;
    const token = await getUpstreamToken(req);
    if (!token) {
      res
        .status(401)
        .json({ error: "Unauthorized", message: "No valid token" });
      return;
    }

    const { entities } = await fetchOntologyDefinition(token);
    const filtered = entityType
      ? entities.filter((e) => e.entity_type === entityType)
      : entities;
    res.json(filtered);
  } catch (error) {
    console.error("[ontology] entities error:", error);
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
      const token = await getUpstreamToken(req);
      if (!token) {
        res
          .status(401)
          .json({ error: "Unauthorized", message: "No valid token" });
        return;
      }

      const { entities } = await fetchOntologyDefinition(token);
      const entity = entities.find(
        (e) => e.entity_type === entityType && e.id === entityId
      );

      if (!entity) {
        res.status(404).json({
          error: "Not found",
          message: `Entity ${entityType}/${entityId} not found`,
        });
        return;
      }
      res.json(entity);
    } catch (error) {
      console.error("[ontology] entity detail error:", error);
      res.status(500).json({
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// GET /api/ontology/relationships
router.get(
  "/relationships",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const token = await getUpstreamToken(req);
      if (!token) {
        res
          .status(401)
          .json({ error: "Unauthorized", message: "No valid token" });
        return;
      }

      const { relationships } = await fetchOntologyDefinition(token);
      res.json(relationships);
    } catch (error) {
      console.error("[ontology] relationships error:", error);
      res.status(500).json({
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// GET /api/ontology/search?q={query}
router.get("/search", async (req: Request, res: Response): Promise<void> => {
  try {
    const query = (req.query.q as string | undefined)?.toLowerCase();
    if (!query) {
      res
        .status(400)
        .json({ error: "Bad request", message: "Missing query parameter 'q'" });
      return;
    }

    const token = await getUpstreamToken(req);
    if (!token) {
      res
        .status(401)
        .json({ error: "Unauthorized", message: "No valid token" });
      return;
    }

    const { entities } = await fetchOntologyDefinition(token);

    const results = entities.filter((e) => {
      if (e.entity_type.toLowerCase().includes(query)) return true;
      for (const propName of Object.keys(e.properties)) {
        if (propName.toLowerCase().includes(query)) return true;
      }
      for (const relName of Object.keys(e.relationships)) {
        if (relName.toLowerCase().includes(query)) return true;
      }
      return false;
    });

    res.json(results);
  } catch (error) {
    console.error("[ontology] search error:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

export { router as ontologyRouter };
