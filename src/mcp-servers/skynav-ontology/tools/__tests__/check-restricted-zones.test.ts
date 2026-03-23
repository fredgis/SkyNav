import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  checkRestrictedZones,
  checkRestrictedZonesSchema,
} from "../check-restricted-zones.js";
import type { FabricIqClient } from "../../fabric-iq-client.js";

describe("check-restricted-zones", () => {
  let mockClient: FabricIqClient;

  beforeEach(() => {
    mockClient = {
      getEntities: vi.fn(),
    } as unknown as FabricIqClient;
  });

  it("should validate input schema", () => {
    const validResult = checkRestrictedZonesSchema.safeParse({
      route_geojson: {
        type: "LineString",
        coordinates: [
          [-122.4194, 37.7749],
          [-122.42, 37.78],
        ],
      },
      altitude_m: 500,
    });
    expect(validResult.success).toBe(true);

    const invalidResult = checkRestrictedZonesSchema.safeParse({
      route_geojson: {
        type: "Point",
        coordinates: [-122.4194, 37.7749],
      },
      altitude_m: 500,
    });
    expect(invalidResult.success).toBe(false);
  });

  it("should return CLEAR when no restricted zones intersect", async () => {
    const mockZones = [
      {
        zone_id: "Z-001",
        name: "Airport Zone",
        zone_type: "TFR",
        min_altitude_m: 0,
        max_altitude_m: 1500,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-122.5, 37.5],
              [-122.3, 37.5],
              [-122.3, 37.6],
              [-122.5, 37.6],
              [-122.5, 37.5],
            ],
          ],
        },
      },
    ];

    vi.spyOn(mockClient, "getEntities").mockResolvedValue(mockZones);

    const result = await checkRestrictedZones(mockClient, {
      route_geojson: {
        type: "LineString",
        coordinates: [
          [-122.0, 37.8],
          [-122.1, 37.9],
        ],
      },
      altitude_m: 500,
    });

    expect(result.status).toBe("CLEAR");
    expect(result.violations).toHaveLength(0);
  });

  it("should return VIOLATION when route intersects restricted zone", async () => {
    const mockZones = [
      {
        zone_id: "Z-001",
        name: "Airport Zone",
        zone_type: "TFR",
        min_altitude_m: 0,
        max_altitude_m: 1500,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-122.5, 37.7],
              [-122.3, 37.7],
              [-122.3, 37.8],
              [-122.5, 37.8],
              [-122.5, 37.7],
            ],
          ],
        },
      },
    ];

    vi.spyOn(mockClient, "getEntities").mockResolvedValue(mockZones);

    const result = await checkRestrictedZones(mockClient, {
      route_geojson: {
        type: "LineString",
        coordinates: [
          [-122.4, 37.75],
          [-122.4, 37.76],
        ],
      },
      altitude_m: 500,
    });

    expect(result.status).toBe("VIOLATION");
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0]?.zone_id).toBe("Z-001");
  });

  it("should respect altitude restrictions", async () => {
    const mockZones = [
      {
        zone_id: "Z-001",
        name: "High Altitude Zone",
        zone_type: "TFR",
        min_altitude_m: 1000,
        max_altitude_m: 2000,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-122.5, 37.7],
              [-122.3, 37.7],
              [-122.3, 37.8],
              [-122.5, 37.8],
              [-122.5, 37.7],
            ],
          ],
        },
      },
    ];

    vi.spyOn(mockClient, "getEntities").mockResolvedValue(mockZones);

    // Flight at 500m should be CLEAR (below restricted altitude)
    const result = await checkRestrictedZones(mockClient, {
      route_geojson: {
        type: "LineString",
        coordinates: [
          [-122.4, 37.75],
          [-122.4, 37.76],
        ],
      },
      altitude_m: 500,
    });

    expect(result.status).toBe("CLEAR");
    expect(result.violations).toHaveLength(0);
  });
});
