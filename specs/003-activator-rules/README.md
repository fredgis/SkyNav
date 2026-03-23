# 003 - Activator Rules

This README is the installation and configuration guide for feature `003-activator-rules`.

The main assets live here:

- `src\activator\rules\`
- `src\activator\templates\`
- `src\kql\schema-extension\`
- `src\kql\enrichment\`
- `.env.template`

## Prerequisites

- Feature 001 installed and able to emit telemetry
- Feature 002 deployed and ingesting into `balloon_telemetry`
- Access to Fabric Activator in the target workspace
- Teams webhook, Power BI streaming destination, and agent webhook prepared

## Step 1 - Configure environment variables

Use the variable names from `.env.template` on `main`:

```powershell
$env:SKYNAV_TEAMS_WEBHOOK_URL = "<teams-webhook>"
$env:SKYNAV_POWERBI_STREAMING_URL = "<powerbi-streaming-url>"
$env:SKYNAV_AGENT_WEBHOOK_URL = "<agent-webhook-url>"
$env:SKYNAV_AGENT_WEBHOOK_TOKEN = "<agent-webhook-token>"
$env:SKYNAV_SMTP_HOST = "<smtp-host>"
$env:SKYNAV_SMTP_PORT = "587"
$env:SKYNAV_SMTP_USERNAME = "<smtp-user>"
$env:SKYNAV_SMTP_PASSWORD = "<smtp-password>"
$env:SKYNAV_MAINTENANCE_EMAIL = "<maintenance-email>"
$env:SKYNAV_ALERT_SUPPRESSION_MINUTES = "10"
```

Important note for this branch history:

- Older docs may mention `SKYNAV_POWERBI_PUSH_URL`
- Older docs may mention `SKYNAV_MCP_WEBHOOK_URL`
- On `main`, prefer `.env.template` and `src\activator\README.md` as the source of truth

## Step 2 - Apply the telemetry schema extension

Feature 003 extends telemetry with `battery_pct`.

Run the KQL scripts from `src\kql\schema-extension\` in your Eventhouse:

- `add-battery-pct.kql`
- `update-mapping.kql`

After that, verify the updated schema with your usual Eventhouse validation queries.

## Step 3 - Review the rule definitions and templates

Before configuring the rules in the Fabric portal, review:

- `src\activator\rules\README.md`
- `src\activator\rules\*.kql`
- `src\activator\rules\*.json`
- `src\activator\templates\*.json`

These files define the five rules:

1. Strong Wind
2. Low Propane
3. Restricted Zone
4. Rapid Descent
5. Low Battery

## Step 4 - Configure the rules in Fabric Activator

Create the five rules in the Activator portal and point each one to the right destination:

- Teams webhook for Strong Wind, Rapid Descent, and Low Battery
- Power BI streaming destination for Low Propane
- SkyNav Agent webhook for Restricted Zone

Use `balloon_telemetry` as the source table and keep the suppression window at 10 minutes unless you intentionally change the alerting policy.

## Step 5 - Validate the rules with simulated data

Start the simulator with scenarios that trigger the rules:

```powershell
Set-Location .\src
$env:SKYNAV_SCENARIO = "strong_wind"
python -m simulator.main
```

Then verify:

- Teams notifications arrive
- The Power BI streaming destination receives low-propane rows
- The agent webhook accepts restricted-zone alerts
- `battery_pct`-based logic works after the schema extension

## Related documents

- `quickstart.md` for the detailed portal walkthrough
- `src\activator\README.md` for the rule catalog
- `contracts\` for alert payload definitions
