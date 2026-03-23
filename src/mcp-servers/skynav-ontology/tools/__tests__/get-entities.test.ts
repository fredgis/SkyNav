import { describe, it, expect, vi, beforeEach } from "vitest";
import { getEntities, getEntitiesSchema } from "../get-entities.js";
import type { FabricIqClient } from "../../fabric-iq-client.js";

describe("get-entities", () => {
  let mockClient: FabricIqClient;

  beforeEach(() => {
    mockClient = {
      getEntities: vi.fn(),
    } as unknown as FabricIqClient;
  });

  it("should validate input schema", () => {
    const validResult = getEntitiesSchema.safeParse({
      entity_type: "Balloon",
    });
    expect(validResult.success).toBe(true);

    const invalidResult = getEntitiesSchema.safeParse({
      entity_type: "InvalidType",
    });
    expect(invalidResult.success).toBe(false);
  });

  it("should return all entities when no type specified", async () => {
    const mockEntities = [
      { entity_type: "Balloon", entity_id: "B-001", name: "Sky Dancer" },
      { entity_type: "Pilot", entity_id: "P-101", name: "John Doe" },
    ];

    vi.spyOn(mockClient, "getEntities").mockResolvedValue(mockEntities);

    const result = await getEntities(mockClient, {});

    expect(result.entities).toEqual(mockEntities);
    expect(mockClient.getEntities).toHaveBeenCalledWith(undefined);
  });

  it("should filter by entity type", async () => {
    const mockEntities = [
      { entity_type: "Balloon", entity_id: "B-001", name: "Sky Dancer" },
      { entity_type: "Balloon", entity_id: "B-002", name: "Cloud Hopper" },
    ];

    vi.spyOn(mockClient, "getEntities").mockResolvedValue(mockEntities);

    const result = await getEntities(mockClient, { entity_type: "Balloon" });

    expect(result.entities).toEqual(mockEntities);
    expect(mockClient.getEntities).toHaveBeenCalledWith("Balloon");
  });

  it("should handle empty results", async () => {
    vi.spyOn(mockClient, "getEntities").mockResolvedValue([]);

    const result = await getEntities(mockClient, { entity_type: "Site" });

    expect(result.entities).toEqual([]);
  });
});
