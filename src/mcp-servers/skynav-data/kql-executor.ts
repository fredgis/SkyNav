import { Client as KustoClient, KustoConnectionStringBuilder } from "azure-kusto-data";
import { DefaultAzureCredential } from "@azure/identity";

export class KqlExecutor {
  private client: KustoClient;
  private database: string;

  constructor(clusterUrl: string, database: string) {
    const credential = new DefaultAzureCredential();
    const kcsb = KustoConnectionStringBuilder.withTokenCredential(
      clusterUrl,
      credential
    );
    this.client = new KustoClient(kcsb);
    this.database = database;
  }

  async query(kql: string): Promise<Record<string, unknown>[]> {
    const response = await this.client.execute(this.database, kql);
    const primaryResult = response.primaryResults[0];
    
    if (!primaryResult) {
      return [];
    }

    const rows: Record<string, unknown>[] = [];
    for (const row of primaryResult.rows()) {
      rows.push(row.toJSON<Record<string, unknown>>());
    }

    return rows;
  }
}
