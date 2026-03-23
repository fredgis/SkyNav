/** Shared test helper: creates an MCP Client connected to the server via InMemoryTransport. */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/index.js";

export interface TestClient {
  client: Client;
  close: () => Promise<void>;
}

/**
 * Creates an MCP Client wired to the SkyNav server via in-memory transports.
 * Returns the client (for callTool/listTools) and a close function.
 */
export async function createTestClient(): Promise<TestClient> {
  const server = createServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  const client = new Client({ name: "test-client", version: "1.0.0" });

  await server.connect(serverTransport);
  await client.connect(clientTransport);

  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}
