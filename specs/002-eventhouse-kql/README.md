# 002 - Eventhouse KQL Data Platform

This README is the installation and deployment guide for feature `002-eventhouse-kql`.

The implementation assets live in these repository paths:

- `infrastructure\eventhub\provision.sh`
- `src\eventhouse\tables.kql`
- `src\eventhouse\mappings.kql`
- `src\eventhouse\policies.kql`
- `src\eventhouse\update-policies.kql`
- `src\eventhouse\verify-schema.kql`
- `src\eventhouse\queries\`

## Prerequisites

- Feature 001 installed and runnable
- Azure CLI logged in
- Access to a Microsoft Fabric workspace with Eventhouse enabled
- A shell able to run `bash` for `infrastructure\eventhub\provision.sh`

## Step 1 - Provision the Azure Event Hub

From the repository root:

```powershell
bash .\infrastructure\eventhub\provision.sh
```

Capture the values printed by the script and set:

```powershell
$env:SKYNAV_EVENTHUB_CONNECTION_STRING = "<simulator-send-connection-string>"
$env:SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING = "<fabric-listen-connection-string>"
$env:SKYNAV_EVENTHUB_NAME = "balloon-telemetry"
```

## Step 2 - Create the Eventhouse in Fabric

In the Fabric portal:

- Create an Eventhouse in the target workspace
- Open its KQL database
- Keep it ready for schema deployment

## Step 3 - Deploy the KQL schema

Run the scripts below in the Eventhouse Query Editor, in this exact order:

1. `src\eventhouse\tables.kql`
2. `src\eventhouse\mappings.kql`
3. `src\eventhouse\policies.kql`
4. `src\eventhouse\update-policies.kql`
5. `src\eventhouse\verify-schema.kql`

## Step 4 - Configure Eventstream

In Fabric, create an Eventstream that:

- Reads from Azure Event Hubs using `SKYNAV_EVENTHUB_CONNECTION_STRING`
- Routes JSON telemetry into the `balloon_telemetry` table
- Uses the `TelemetryMapping` ingestion mapping

## Step 5 - Verify end-to-end ingestion

Start the simulator from feature 001:

```powershell
$env:SKYNAV_EVENTHUB_CONNECTION_STRING = "<simulator-send-connection-string>"
$env:SKYNAV_EVENTHUB_NAME = "balloon-telemetry"
Set-Location .\src
python -m simulator.main
```

Then execute the validation query from:

- `src\eventhouse\queries\verify-ingestion.kql`

## Step 6 - Run the operational queries

The query library is in `src\eventhouse\queries\`:

- `fleet-position.kql`
- `time-series-agg.kql`
- `anomaly-detection.kql`
- `alert-generation.kql`
- `weather-correlation.kql`
- `operational-health.kql`

## Notes

- Feature 002 depends directly on feature 001 telemetry format
- Column names in `balloon_telemetry` must stay aligned with `src\simulator\models.py`
- If you change the simulator schema, update the KQL schema and mappings in the same change set

## Related documents

- `quickstart.md` for the original portal runbook
- `src\eventhouse\README.md` for the script catalog
- `spec.md` and `contracts\` for schema and query expectations
