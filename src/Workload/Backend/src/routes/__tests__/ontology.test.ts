import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import express from "express";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { ontologyRouter } from "../ontology.js";

const MOCK_ONTOLOGY_API_URL = "https://api.fabric.microsoft.com/ontology";
const MOCK_ONTOLOGY_NAME = "skynav";

const mockServer = setupServer(
  http.get(`${MOCK_ONTOLOGY_API_URL}/ontologies/${MOCK_ONTOLOGY_NAME}/entities`, () => {
    return HttpResponse.json({
      entities: [
        { id: "B-001", type: "Balloon", name: "Spirit of Adventure" },
        { id: "B-002", type: "Balloon", name: "Cloud Dancer" },
      ],
    });
  }),

  http.get(
    `${MOCK_ONTOLOGY_API_URL}/ontologies/${MOCK_ONTOLOGY_NAME}/entities/Balloon/B-001`,
    () => {
      return HttpResponse.json({
        id: "B-001",
        type: "Balloon",
        name: "Spirit of Adventure",
        registration: "N12345",
        envelope_volume_m3: 2800,
      });
    }
  ),

  http.get(`${MOCK_ONTOLOGY_API_URL}/ontologies/${MOCK_ONTOLOGY_NAME}/relationships`, () => {
    return HttpResponse.json({
      relationships: [
        {
          from: { type: "Balloon", id: "B-001" },
          to: { type: "Pilot", id: "P-101" },
          type: "CERTIFIED_TO_FLY",
        },
      ],
    });
  }),

  http.get(`${MOCK_ONTOLOGY_API_URL}/ontologies/${MOCK_ONTOLOGY_NAME}/search`, () => {
    return HttpResponse.json({
      results: [
        { id: "B-001", type: "Balloon", name: "Spirit of Adventure", score: 0.95 },
      ],
    });
  })
);

beforeEach(() => {
  mockServer.listen();
  process.env.SKYNAV_ONTOLOGY_API_URL = MOCK_ONTOLOGY_API_URL;
  process.env.SKYNAV_ONTOLOGY_NAME = MOCK_ONTOLOGY_NAME;
  process.env.NODE_ENV = "development"; // Skip auth in tests
});

afterEach(() => {
  mockServer.resetHandlers();
  delete process.env.SKYNAV_ONTOLOGY_API_URL;
  delete process.env.SKYNAV_ONTOLOGY_NAME;
  delete process.env.NODE_ENV;
});

afterEach(() => {
  mockServer.close();
});

const app = express();
app.use(express.json());
// Mock Fabric context for tests (auth middleware is not mounted)
app.use((_req, _res, next) => {
  _req.fabricContext = { token: "mock-fabric-token", workspaceId: "test-ws", userId: "test-user" };
  next();
});
app.use("/api/ontology", ontologyRouter);

describe("Ontology Routes", () => {
  it("GET /api/ontology/entities returns all entities", async () => {
    const response = await request(app).get("/api/ontology/entities");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      entities: [
        { id: "B-001", type: "Balloon", name: "Spirit of Adventure" },
        { id: "B-002", type: "Balloon", name: "Cloud Dancer" },
      ],
    });
  });

  it("GET /api/ontology/entities?type=Balloon filters by type", async () => {
    const response = await request(app).get("/api/ontology/entities?type=Balloon");

    expect(response.status).toBe(200);
    expect(response.body.entities).toBeDefined();
  });

  it("GET /api/ontology/entities/:entityType/:entityId returns entity detail", async () => {
    const response = await request(app).get("/api/ontology/entities/Balloon/B-001");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: "B-001",
      type: "Balloon",
      name: "Spirit of Adventure",
      registration: "N12345",
      envelope_volume_m3: 2800,
    });
  });

  it("GET /api/ontology/relationships returns all relationships", async () => {
    const response = await request(app).get("/api/ontology/relationships");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      relationships: [
        {
          from: { type: "Balloon", id: "B-001" },
          to: { type: "Pilot", id: "P-101" },
          type: "CERTIFIED_TO_FLY",
        },
      ],
    });
  });

  it("GET /api/ontology/search returns search results", async () => {
    const response = await request(app).get("/api/ontology/search?q=Spirit");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      results: [
        { id: "B-001", type: "Balloon", name: "Spirit of Adventure", score: 0.95 },
      ],
    });
  });

  it("GET /api/ontology/search returns 400 without query parameter", async () => {
    const response = await request(app).get("/api/ontology/search");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: "Bad request",
      message: "Missing query parameter 'q'",
    });
  });
});
