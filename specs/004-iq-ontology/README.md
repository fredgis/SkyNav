# 004 - IQ Ontology

This README is the installation and provisioning guide for feature `004-iq-ontology`.

On `main`, the ontology-related assets are split between the feature docs and the infrastructure folder:

- `infrastructure\iq-ontology\deploy-ontology.ps1`
- `infrastructure\iq-ontology\seed-data\`
- `infrastructure\iq-ontology\skynav-seed-reference-data.ipynb`
- `infrastructure\iq-ontology\seed_lakehouse.py`
- `infrastructure\iq-ontology\SEEDING-STATUS.md`

## Prerequisites

- Feature 002 deployed with Eventhouse available
- A Fabric workspace and a reference-data Lakehouse
- Azure CLI logged in with an account that can deploy Fabric resources
- PowerShell 7+

## Step 1 - Set the Fabric environment values

At minimum, set:

```powershell
$env:SKYNAV_FABRIC_WORKSPACE_ID = "<workspace-guid>"
$env:SKYNAV_FABRIC_DATABASE_ID = "<kql-database-guid>"
```

Optional CI/CD service principal values are already documented in `.env.template`.

## Step 2 - Seed the reference data Lakehouse

The current `main` branch uses a dual-store pattern:

- Eventhouse for live telemetry
- Lakehouse for static reference data used by the ontology

The most reliable seeding path is the Fabric notebook:

1. Open `infrastructure\iq-ontology\skynav-seed-reference-data.ipynb` in Fabric
2. Attach the target Lakehouse
3. Run all cells

If you prefer a manual portal workflow, upload the CSVs from:

- `infrastructure\iq-ontology\seed-data\`

Important:

- `seed-via-sql.ps1` documents why the Lakehouse SQL endpoint is read-only
- `seed_lakehouse.py` is a Spark-oriented helper, not a plain local Python bootstrap

## Step 3 - Review deployment identifiers before execution

Before running the ontology deployment script, review the identifiers declared at the top of:

- `infrastructure\iq-ontology\deploy-ontology.ps1`

The current script contains workspace, item, and store identifiers that are environment-specific. Update them to match your Fabric workspace, Eventhouse, Lakehouse, and ontology item before execution.

## Step 4 - Deploy the ontology

From the repository root:

```powershell
.\infrastructure\iq-ontology\deploy-ontology.ps1
```

This publishes the ontology definition and binds:

- Static reference entities from the Lakehouse
- Time-series telemetry from Eventhouse

## Step 5 - Validate the ontology

After deployment:

- Verify the ontology item opens correctly in Fabric
- Confirm the expected entities exist: Balloon, Pilot, Flight, Site, RestrictedZone, WeatherObservation
- Check that the graph relationships resolve correctly
- Validate that reference data and telemetry bindings are both active

## Recommended verification assets

- `SEEDING-STATUS.md` for the current seeding status and portal workflow
- `quickstart.md` for the original provisioning flow
- `data-model.md` and `contracts\iq-table-schemas.md` for entity and relationship expectations

## Related documents

- `plan.md` for the dual-store architecture decision
- `quickstart.md` for the original provisioning runbook
- `data-model.md` for the reference tables and relationship model
