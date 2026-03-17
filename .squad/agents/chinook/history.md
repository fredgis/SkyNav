# Chinook — History

## Project Context

- **Project:** SkyNav — Hot air balloon fleet management platform
- **User:** Fred (fredgis)
- **Tech Stack:** PowerShell 7+, Pester, Fabric REST API, Azure authentication
- **Feature:** 004-iq-ontology — IQ Ontology & Reference Data Infrastructure
- **Branch:** `004-iq-ontology`

## Key Architecture

- FabricHelpers.psm1 provides shared functions: Get-FabricAccessToken, Invoke-FabricKqlCommand, Invoke-FabricKqlQuery, Assert-EnvironmentVariables
- Fabric REST API: POST to workspaces/{id}/kqlDatabases/{id}/executeCommand (DDL) and executeQuery (reads)
- Authentication: Connect-AzAccount (interactive) or service principal (SKYNAV_FABRIC_CLIENT_ID/SECRET/TENANT_ID)
- Provisioning runs 3 phases: tables → seed data → validation
- Pester tests mock Fabric API calls, verify ordering and error handling

## Key Files

- Spec: `specs/004-iq-ontology/spec.md`
- Quickstart: `specs/004-iq-ontology/quickstart.md`
- Research: `specs/004-iq-ontology/research.md`
- Tasks: `specs/004-iq-ontology/tasks.md`
- Provisioning scripts: `src/provisioning/*.ps1`
- Helper module: `src/provisioning/FabricHelpers.psm1`
- Pester tests: `src/provisioning/Provision-IQOntology.Tests.ps1`

## Learnings

*(Append here as work progresses)*
