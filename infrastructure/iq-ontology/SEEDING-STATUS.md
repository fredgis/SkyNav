# SkyNav Reference Data Seeding — Status & Next Steps

## ✅ Completed

1. **Updated Seed CSVs** — All 6 CSV files now have 20-balloon fleet data aligned with IQ table schemas:
   -infrastructure/iq-ontology/seed-data/iq_balloons.csv` (20 rows)
   - `infrastructure/iq-ontology/seed-data/iq_pilots.csv` (11 rows)
   - `infrastructure/iq-ontology/seed-data/iq_flights.csv` (20 rows)
   - `infrastructure/iq-ontology/seed-data/iq_sites.csv` (6 rows)
   - `infrastructure/iq-ontology/seed-data/iq_restricted_zones.csv` (3 rows)
   - `infrastructure/iq-ontology/seed-data/iq_pilot_balloon_certification.csv` (20 rows)

2. **Created Fabric Notebook** — PySpark notebook ready to populate Lakehouse:
   - **Local path**: `infrastructure/iq-ontology/skynav-seed-reference-data.ipynb`
   - **Fabric artifact**: `skynav-seed-reference-data` (ID `b04f80bc-9794-41e5-ae46-73ec3e741d8b`)
   - **Workspace**: SkyNav (`7b7a88b0-8870-48df-b040-3843e587cb9a`)
   - **Status**: Created in Fabric portal, notebook definition uploaded

3. **Identified Fabric Constraints**:
   - Fabric Lakehouse SQL endpoints are **READ-ONLY** → Cannot create tables via T-SQL
   - Tables must be created via **Spark notebooks** (PySpark/Scala), Data pipelines, or OneLake file API
   - Notebook execution via Fabric Jobs API failed (likely missing Lakehouse attachment metadata)

## 📋 Manual Completion Steps (5-10 minutes)

### Option A: Execute Notebook in Fabric Portal (Recommended)

1. **Open Fabric Portal**: https://app.fabric.microsoft.com/
2. **Navigate to SkyNav workspace**
3. **Open notebook**: `skynav-seed-reference-data`
4. **Attach Lakehouse**: 
   - Click "Add" → Select `skynav_reference_data` Lakehouse
5. **Select kernel**: Microsoft Fabric Runtime - PySpark
6. **Run all cells**: Click "Run all" or Ctrl+Shift+Enter
7. **Verify**: Should complete in ~2-3 minutes, creating 6 Delta tables

### Option B: Upload CSV via Fabric Portal

1. **Open Fabric Portal** → SkyNav workspace
2. **Open Lakehouse**: `skynav_reference_data`
3. **Upload CSV files** (6 files from `infrastructure/iq-ontology/seed-data/`)
4. **Import to tables**: Right-click each CSV → "Load to new table"

### Option C: Use Fabric Data Pipeline

1. Create new Data Pipeline in Fabric
2. Add "Copy Data" activity
3. Source: Local CSV files (uploaded to OneLake Files)
4. Sink: Lakehouse Tables
5. Run pipeline

## 🔍 Verification Query (KQL or Spark SQL)

After seeding, verify with:

```sql
-- In Eventhouse KQL queryset or Lakehouse SQL endpoint
SELECT 
    'iq_balloons' as table_name, COUNT(*) as row_count FROM iq_balloons
UNION ALL
SELECT 'iq_pilots', COUNT(*) FROM iq_pilots
UNION ALL
SELECT 'iq_flights', COUNT(*) FROM iq_flights
UNION ALL
SELECT 'iq_sites', COUNT(*) FROM iq_sites
UNION ALL
SELECT 'iq_restricted_zones', COUNT(*) FROM iq_restricted_zones
UNION ALL
SELECT 'iq_pilot_balloon_certification', COUNT(*) FROM iq_pilot_balloon_certification;
```

Expected output:
```
iq_balloons: 20
iq_pilots: 11
iq_flights: 20
iq_sites: 6
iq_restricted_zones: 3
iq_pilot_balloon_certification: 20
```

## 🚀 Next Steps After Seeding

1. **Restart Eventstream**: `skynav-telemetry-stream` (if still stopped)
2. **Relaunch Simulator**: 20-balloon fleet with EventHub connection
   ```powershell
   cd SkyNav-iot\src
   $env:SKYNAV_FLEET_SIZE = "20"
   $env:SKYNAV_EVENTHUB_CONNECTION_STRING = "Endpoint=sb://eh-idoc-flt4821.servicebus.windows.net/;SharedAccessKeyName=simulator-send;SharedAccessKey=N59BMJ5FpsXEqkd10w71YOZOwB16+H2eX+AEhM6RmwQ=;EntityPath=idoc-events"
   $env:CESIUM_ION_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiIwYjM4NDEzNS00NTBiLTQ0ZTItYjgzZS04MTFhYzdlYzJlZDkiLCJpZCI6NDA1MDY4LCJpYXQiOjE3NzQwMDA5NjV9.tlEML9A120EPDsYIB9apR9AJ-qeW6WteLOP-R3-h5gE"
   python viewer/server.py
   ```
3. **Verify new telemetry**: Check `balloon_telemetry` table for balloon IDs B-001 through B-020
4. **Test IQ ontology queries**: Use Fabric IQ to query relationships between balloons, pilots, flights, and sites

## 📁 Artifacts Created

- [skynav-seed-reference-data.ipynb](infrastructure/iq-ontology/skynav-seed-reference-data.ipynb) — Local PySpark notebook (ready to execute)
- [seed-via-sql.ps1](infrastructure/iq-ontology/seed-via-sql.ps1) — PowerShell script demonstrating SQL endpoint limitation
- [seed_lakehouse.py](infrastructure/iq-ontology/seed_lakehouse.py) — Python script using OneLake ABFSS (requires Spark runtime)
- Fabric notebook artifact: `skynav-seed-reference-data` (ID `b04f80bc-9794-41e5-ae46-73ec3e741d8b`)

## 🔗 References

- **Fabric Workspace**: https://app.fabric.microsoft.com/groups/7b7a88b0-8870-48df-b040-3843e587cb9a
- **Lakehouse**: skynav_reference_data (`c65fc27b-939e-44b9-9e61-f24576c95d15`)
- **Eventhouse KQL DB**: skynav-eventhouse (`68ef3637-e57e-4a23-840c-3f7b3afbba1b`)
- **Eventstream**: skynav-telemetry-stream (`09b37061-4934-4072-b3d3-fafa0fed3bb2`)
