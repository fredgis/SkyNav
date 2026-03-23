import { beforeAll, afterEach, afterAll } from "vitest";
import { setupServer } from "msw/node";
import { openmeteoHandlers } from "./handlers/openmeteo.js";
import { elevationHandlers } from "./handlers/elevation.js";
import { faaHandlers } from "./handlers/faa.js";
import { nominatimHandlers } from "./handlers/nominatim.js";
import { overpassHandlers } from "./handlers/overpass.js";
import { sunriseSunsetHandlers } from "./handlers/sunrise-sunset.js";

export const mockServer = setupServer(
  ...openmeteoHandlers,
  ...elevationHandlers,
  ...faaHandlers,
  ...nominatimHandlers,
  ...overpassHandlers,
  ...sunriseSunsetHandlers,
);

beforeAll(() => mockServer.listen({ onUnhandledRequest: "error" }));
afterEach(() => mockServer.resetHandlers());
afterAll(() => mockServer.close());
