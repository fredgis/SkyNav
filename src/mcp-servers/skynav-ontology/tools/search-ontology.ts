import { z } from "zod";
import type { FabricIqClient } from "../fabric-iq-client.js";

export const searchOntologySchema = z.object({
  query: z.string().describe("Search query text"),
  entity_type: z.string().optional().describe("Optional entity type filter"),
});

export async function searchOntology(
  client: FabricIqClient,
  input: z.infer<typeof searchOntologySchema>
): Promise<{ results: unknown[] }> {
  const results = await client.searchEntities(input.query, input.entity_type);
  return { results };
}
