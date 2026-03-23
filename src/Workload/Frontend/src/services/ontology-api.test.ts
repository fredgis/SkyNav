import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  fetchEntities,
  fetchRelationships,
  fetchEntityDetail,
  searchEntities,
  clearCache,
} from "./ontology-api";
import type { OntologyEntity, OntologyRelationship } from "@/lib/types";

const mockEntities: OntologyEntity[] = [
  {
    entity_type: "Balloon",
    id: "B-001",
    properties: { registration: "F-HBAL", envelope_volume_m3: 3000 },
    relationships: { pilots: ["P-001"] },
  },
  {
    entity_type: "Pilot",
    id: "P-001",
    properties: { name: "Jean Dupont", license_number: "PPL-001" },
    relationships: { balloons: ["B-001"] },
  },
];

const mockRelationships: OntologyRelationship[] = [
  {
    source_type: "Balloon",
    target_type: "Pilot",
    relation_type: "many_to_many",
    relation_name: "certified_pilots",
  },
  {
    source_type: "Flight",
    target_type: "Balloon",
    relation_type: "one_to_many",
    relation_name: "flight_balloon",
  },
];

describe("ontology-api", () => {
  beforeEach(() => {
    clearCache();
    globalThis.fetch = vi.fn() as unknown as typeof globalThis.fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("fetchEntities", () => {
    it("fetches entities from API", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockEntities,
      });

      const result = await fetchEntities();
      expect(result).toEqual(mockEntities);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/ontology/entities",
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });

    it("returns cached entities on second call", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockEntities,
      });

      const result1 = await fetchEntities();
      const result2 = await fetchEntities();

      expect(result1).toEqual(mockEntities);
      expect(result2).toEqual(mockEntities);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it("handles HTTP errors", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      const result = await fetchEntities();
      expect(result).toMatchObject({
        error: "HTTP_ERROR",
        message: expect.stringContaining("404"),
      });
    });

    it("handles network errors", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Network timeout")
      );

      const result = await fetchEntities();
      expect(result).toMatchObject({
        error: "NETWORK_ERROR",
        message: "Network timeout",
      });
    });
  });

  describe("fetchRelationships", () => {
    it("fetches relationships from API", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockRelationships,
      });

      const result = await fetchRelationships();
      expect(result).toEqual(mockRelationships);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/ontology/relationships",
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });

    it("caches relationship results", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockRelationships,
      });

      await fetchRelationships();
      const result2 = await fetchRelationships();

      expect(result2).toEqual(mockRelationships);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("fetchEntityDetail", () => {
    it("fetches entity detail by type and ID", async () => {
      const entity = mockEntities[0];
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => entity,
      });

      const result = await fetchEntityDetail("Balloon", "B-001");
      expect(result).toEqual(entity);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/ontology/entities/Balloon/B-001",
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });

    it("caches entity detail results", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockEntities[0],
      });

      await fetchEntityDetail("Balloon", "B-001");
      const result2 = await fetchEntityDetail("Balloon", "B-001");

      expect(result2).toEqual(mockEntities[0]);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("searchEntities", () => {
    it("searches entities with query parameter", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => [mockEntities[0]],
      });

      const result = await searchEntities("Balloon");
      expect(result).toEqual([mockEntities[0]]);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/ontology/entities/search?q=Balloon",
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });

    it("returns empty array for empty query", async () => {
      const result = await searchEntities("");
      expect(result).toEqual([]);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it("URL encodes search query", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      });

      await searchEntities("Jean Dupont");
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/ontology/entities/search?q=Jean%20Dupont",
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });

    it("normalizes malformed entities from the API", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: "X-001", properties: null, relationships: { pilot: "Pilot" } },
        ],
      });

      const result = await fetchEntities();
      expect(result).toEqual([
        {
          entity_type: "Unknown",
          id: "X-001",
          properties: {},
          relationships: { pilot: ["Pilot"] },
        },
      ]);
    });
  });

  describe("clearCache", () => {
    it("clears all cached data", async () => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: true,
        json: async () => mockEntities,
      });

      await fetchEntities();
      clearCache();
      await fetchEntities();

      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    });
  });
});
