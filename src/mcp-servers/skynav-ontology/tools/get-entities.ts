import { z } from "zod";
import type { FabricIqClient } from "../fabric-iq-client.js";

export const getEntitiesSchema = z.object({
  entity_type: z
    .enum(["Balloon", "Pilot", "Flight", "Site", "RestrictedZone", "WeatherWindow"])
    .optional()
    .describe("Optional entity type filter"),
});

export async function getEntities(
  client: FabricIqClient,
  input: z.infer<typeof getEntitiesSchema>
): Promise<{ entities: unknown[] }> {
  const entities = await client.getEntities(input.entity_type);
  return { entities };
}
