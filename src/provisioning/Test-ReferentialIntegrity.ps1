# =============================================================================
# Test-ReferentialIntegrity.ps1 — Run validation queries and report results
# =============================================================================
# Executes validate_referential_integrity.kql and validate_seed_data.kql,
# parses results, and reports PASS/FAIL per check.
# Returns non-zero exit code if any check fails (SC-009).
# Spec: US5, FR-021, SC-004, SC-009
# =============================================================================

[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Import-Module (Join-Path $scriptDir 'FabricHelpers.psm1') -Force

Assert-EnvironmentVariables

$token = Get-FabricAccessToken

$repoRoot      = Split-Path -Parent (Split-Path -Parent $scriptDir)
$validationDir = Join-Path $repoRoot 'src' 'eventhouse' 'validation'

$totalViolations = 0
$allPassed       = $true

# --- Referential integrity checks ---
$riFile  = Join-Path $validationDir 'validate_referential_integrity.kql'
$riQuery = Get-Content -Path $riFile -Raw
$riResult = Invoke-FabricKqlQuery -Query $riQuery -Token $token

if ($riResult -and $riResult.results) {
    foreach ($table in $riResult.results) {
        if ($table.data) {
            foreach ($row in $table.data) {
                $checkName      = $row.check_name
                $status         = $row.status
                $violationCount = [int]$row.violation_count

                if ($status -eq 'PASS') {
                    Write-Host "  ✓ $checkName" -ForegroundColor Green
                }
                else {
                    Write-Host "  ✗ $checkName ($violationCount violations)" -ForegroundColor Red
                    $allPassed = $false
                    $totalViolations += $violationCount
                }
            }
        }
    }
}

# --- Seed data quality checks ---
$sdFile  = Join-Path $validationDir 'validate_seed_data.kql'
$sdQuery = Get-Content -Path $sdFile -Raw
$sdResult = Invoke-FabricKqlQuery -Query $sdQuery -Token $token

if ($sdResult -and $sdResult.results) {
    foreach ($table in $sdResult.results) {
        if ($table.data) {
            foreach ($row in $table.data) {
                $checkName = $row.check_name
                $status    = $row.status
                $details   = $row.details

                if ($status -eq 'PASS') {
                    Write-Host "  ✓ $checkName ($details)" -ForegroundColor Green
                }
                else {
                    Write-Host "  ✗ $checkName ($details)" -ForegroundColor Red
                    $allPassed = $false
                    $totalViolations++
                }
            }
        }
    }
}

if (-not $allPassed) {
    Write-Host "`nValidation FAILED — $totalViolations violation(s) detected." -ForegroundColor Red
    exit 1
}

Write-Host "`nAll validation checks passed." -ForegroundColor Green

[PSCustomObject]@{
    AllPassed       = $allPassed
    TotalViolations = $totalViolations
}
