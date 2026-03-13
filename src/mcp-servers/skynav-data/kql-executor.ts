import { KustoClient, KustoConnectionStringBuilder } from "@azure/data-explorer";
import { DefaultAzureCredential } from "@azure/identity";

export class KqlExecutor {
  private client: KustoClient;
  private database: string;

  constructor(clusterUrl: string, database: string) {
    const credential = new DefaultAzureCredential();
    const kcsb = KustoConnectionStringBuilder.withAadApplicationCredentialAuthentication(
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
      const record: Record<string, unknown> = {};
      primaryResult.columns.forEach((col, idx) => {
        record[col.name] = idx < (row as unknown[]).length ? row[idx] : null;
      });
      rows.push(record);
    }

    return rows;
  }
}
