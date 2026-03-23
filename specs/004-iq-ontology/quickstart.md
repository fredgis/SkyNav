# Quickstart: IQ Ontology & Reference Data Infrastructure

**Feature**: 004-iq-ontology

## Prerequisites

- PowerShell 7+
- Az PowerShell module (`Install-Module Az -Scope CurrentUser`)
- Microsoft Fabric workspace with an Eventhouse (KQL Database) provisioned
- Azure AD account with Contributor access to the Fabric workspace

## Environment Setup

Set the required environment variables:

```powershell
# Required — Fabric workspace and database identifiers
$env:SKYNAV_FABRIC_WORKSPACE_ID = "<your-workspace-guid>"
$env:SKYNAV_FABRIC_DATABASE_ID  = "<your-database-guid>"
```

For CI/CD (service principal authentication):

```powershell
$env:SKYNAV_FABRIC_TENANT_ID     = "<your-tenant-guid>"
$env:SKYNAV_FABRIC_CLIENT_ID     = "<your-client-id>"
$env:SKYNAV_FABRIC_CLIENT_SECRET = "<your-client-secret>"
```

## Full Provisioning (One Command)

Run the orchestrator script to create tables, load seed data, and validate integrity:

```powershell
./src/provisioning/Provision-IQOntology.ps1
```

Expected output:

```text
[1/3] Creating IQ tables...
  ✓ iq_sites
  ✓ iq_balloons
  ✓ iq_pilots
  ✓ iq_pilot_balloon_certification
  ✓ iq_restricted_zones
  ✓ iq_flights
[2/3] Loading seed data...
  ✓ iq_sites (7 rows)
  ✓ iq_balloons (5 rows)
  ✓ iq_pilots (5 rows)
  ✓ iq_restricted_zones (3 rows)
  ✓ iq_pilot_balloon_certification (8 rows)
  ✓ iq_flights (6 rows)
[3/3] Validating referential integrity...
  ✓ All balloon home_site_id references valid
  ✓ All certification pilot_id references valid
  ✓ All certification balloon_id references valid
  ✓ All flight balloon_id references valid
  ✓ All flight pilot_id references valid
  ✓ All flight launch_site_id references valid
  ✓ All flight landing_site_id references valid
  ✓ All pilot license_number values unique
Provisioning complete. 6 tables, 34 seed rows, 0 integrity violations.
```

## Individual Steps

### Step 1: Create Tables Only

```powershell
./src/provisioning/New-EventhouseTables.ps1
```

### Step 2: Load Seed Data Only

```powershell
./src/provisioning/Import-SeedData.ps1
```

### Step 3: Validate Integrity Only

```powershell
./src/provisioning/Test-ReferentialIntegrity.ps1
```

## Re-running (Idempotency)

All scripts are idempotent. Re-running any step does not create errors or duplicate data:

```powershell
# Safe to run multiple times
./src/provisioning/Provision-IQOntology.ps1
./src/provisioning/Provision-IQOntology.ps1
./src/provisioning/Provision-IQOntology.ps1
# All three executions succeed with identical final state
```

## Verifying Enrichment Queries

After provisioning, run the enrichment queries against the seeded database:

```powershell
# Execute an enrichment query manually via KQL
# (requires balloon_telemetry data from the IoT simulator)
# Copy contents of src/eventhouse/enrichment/enrich-balloon.kql
# and execute in the Fabric KQL Queryset
```

## Running Tests

```powershell
# Run Pester tests for provisioning scripts
Invoke-Pester ./src/provisioning/Provision-IQOntology.Tests.ps1 -Output Detailed
```
