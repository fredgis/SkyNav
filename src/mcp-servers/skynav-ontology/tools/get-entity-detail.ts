import { z } from "zod";
import type { FabricIqClient } from "../fabric-iq-client.js";

export const getEntityDetailSchema = z.object({
  entity_type: z.string().describe("Entity type (e.g., Balloon, Pilot)"),
  entity_id: z.string().describe("Unique entity identifier"),
});

export async function getEntityDetail(
  client: FabricIqClient,
  input: z.infer<typeof getEntityDetailSchema>
): Promise<{ entity: unknown }> {
  const entity = await client.getEntityDetail(input.entity_type, input.entity_id);
  return { entity };
}
