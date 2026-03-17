# =============================================================================
# New-EventhouseTables.ps1 — Create all 6 IQ ontology tables in Fabric Eventhouse
# =============================================================================
# Executes .create-merge KQL scripts from src/eventhouse/tables/ in dependency order.
# Idempotent: safe to re-run without data loss (FR-002).
# Spec: US1, FR-001, FR-002
# =============================================================================

[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Import-Module (Join-Path $scriptDir 'FabricHelpers.psm1') -Force

Assert-EnvironmentVariables

$token = Get-FabricAccessToken

# Table creation order respects dependency: sites first (referenced by balloons, flights)
$tables = @(
    'iq_sites',
    'iq_balloons',
    'iq_pilots',
    'iq_pilot_balloon_certification',
    'iq_restricted_zones',
    'iq_flights'
)

$repoRoot = Split-Path -Parent (Split-Path -Parent $scriptDir)
$tablesDir = Join-Path $repoRoot 'src' 'eventhouse' 'tables'

$successCount = 0
$errors = @()

foreach ($table in $tables) {
    $kqlFile = Join-Path $tablesDir "$table.kql"

    if (-not (Test-Path $kqlFile)) {
        $errors += "File not found: $kqlFile"
        Write-Host "  ✗ $table — file not found" -ForegroundColor Red
        continue
    }

    try {
        $command = Get-Content -Path $kqlFile -Raw
        Invoke-FabricKqlCommand -Command $command -Token $token | Out-Null
        Write-Host "  ✓ $table" -ForegroundColor Green
        $successCount++
    }
    catch {
        $errors += "${table}: $($_.Exception.Message)"
        Write-Host "  ✗ $table — $($_.Exception.Message)" -ForegroundColor Red
    }
}

[PSCustomObject]@{
    TablesCreated = $successCount
    TablesTotal   = $tables.Count
    Errors        = $errors
}
