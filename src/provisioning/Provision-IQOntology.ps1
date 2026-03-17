# =============================================================================
# Provision-IQOntology.ps1 — Orchestrator for IQ ontology provisioning
# =============================================================================
# Single command to create tables, load seed data, and validate integrity.
# Idempotent: safe to re-run any number of times (SC-002).
# Target: < 2 minutes end-to-end (SC-008).
# Spec: US5, SC-001, SC-008, SC-010
# =============================================================================

[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Import-Module (Join-Path $scriptDir 'FabricHelpers.psm1') -Force

# Fail fast on missing env vars (FR-020)
Assert-EnvironmentVariables

$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

# --- Phase 1/3: Create tables ---
Write-Host "[1/3] Creating IQ tables..." -ForegroundColor Cyan
$tableResult = & (Join-Path $scriptDir 'New-EventhouseTables.ps1')

if ($tableResult.Errors.Count -gt 0) {
    Write-Host "`nProvisioning FAILED at phase 1 (table creation)." -ForegroundColor Red
    foreach ($err in $tableResult.Errors) {
        Write-Host "  Error: $err" -ForegroundColor Red
    }
    exit 1
}

# --- Phase 2/3: Load seed data ---
Write-Host "`n[2/3] Loading seed data..." -ForegroundColor Cyan
$seedResult = & (Join-Path $scriptDir 'Import-SeedData.ps1')

if ($seedResult.Errors.Count -gt 0) {
    Write-Host "`nProvisioning FAILED at phase 2 (seed data loading)." -ForegroundColor Red
    foreach ($err in $seedResult.Errors) {
        Write-Host "  Error: $err" -ForegroundColor Red
    }
    exit 1
}

# --- Phase 3/3: Validate integrity ---
Write-Host "`n[3/3] Validating referential integrity..." -ForegroundColor Cyan
$validationResult = & (Join-Path $scriptDir 'Test-ReferentialIntegrity.ps1')

$stopwatch.Stop()
$elapsed = $stopwatch.Elapsed

$tablesCreated  = $tableResult.TablesCreated
$totalSeedRows  = $seedResult.TotalRows
$violations     = if ($validationResult) { $validationResult.TotalViolations } else { 0 }

Write-Host "`nProvisioning complete. $tablesCreated tables, $totalSeedRows seed rows, $violations integrity violations. ($('{0:mm\:ss}' -f $elapsed))" -ForegroundColor Green
