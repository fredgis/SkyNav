import { z } from "zod";
import type { FabricIqClient } from "../fabric-iq-client.js";

export const getRelationshipsSchema = z.object({
  source_type: z.string().optional().describe("Optional source entity type filter"),
  target_type: z.string().optional().describe("Optional target entity type filter"),
});

export async function getRelationships(
  client: FabricIqClient,
  input: z.infer<typeof getRelationshipsSchema>
): Promise<{ relationships: unknown[] }> {
  const relationships = await client.getRelationships(
    input.source_type,
    input.target_type
  );
  return { relationships };
}
