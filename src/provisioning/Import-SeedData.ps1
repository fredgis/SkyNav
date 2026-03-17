# =============================================================================
# Import-SeedData.ps1 — Load seed data into IQ ontology tables
# =============================================================================
# Loads seed data from src/eventhouse/seed/ in dependency order (FR-013, research R8).
# Idempotent: skips tables that already have data (research R2, FR-014).
# Spec: US2, FR-011, FR-012, FR-013, FR-014
# =============================================================================

[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Import-Module (Join-Path $scriptDir 'FabricHelpers.psm1') -Force

Assert-EnvironmentVariables

$token = Get-FabricAccessToken

# Dependency order per FR-013 and research R8
$seedOrder = @(
    @{ Table = 'iq_sites';                        File = 'seed_sites.kql' },
    @{ Table = 'iq_balloons';                     File = 'seed_balloons.kql' },
    @{ Table = 'iq_pilots';                       File = 'seed_pilots.kql' },
    @{ Table = 'iq_restricted_zones';             File = 'seed_restricted_zones.kql' },
    @{ Table = 'iq_pilot_balloon_certification';  File = 'seed_certifications.kql' },
    @{ Table = 'iq_flights';                      File = 'seed_flights.kql' }
)

$repoRoot = Split-Path -Parent (Split-Path -Parent $scriptDir)
$seedDir  = Join-Path $repoRoot 'src' 'eventhouse' 'seed'

$totalRows = 0
$errors    = @()

foreach ($entry in $seedOrder) {
    $table   = $entry.Table
    $kqlFile = Join-Path $seedDir $entry.File

    if (-not (Test-Path $kqlFile)) {
        $errors += "File not found: $kqlFile"
        Write-Host "  ✗ $table — file not found" -ForegroundColor Red
        continue
    }

    try {
        # Check if table already has data (idempotent guard)
        $countResult = Invoke-FabricKqlQuery -Query "$table | count" -Token $token
        $rowCount    = 0

        if ($countResult -and $countResult.results -and $countResult.results.Count -gt 0) {
            $rows = $countResult.results[0].data
            if ($rows -and $rows.Count -gt 0) {
                $rowCount = [int]$rows[0].Count
            }
        }

        if ($rowCount -gt 0) {
            Write-Host "  ⊘ $table ($rowCount rows — already populated, skipping)" -ForegroundColor Yellow
            $totalRows += $rowCount
            continue
        }

        # Load seed data
        $command = Get-Content -Path $kqlFile -Raw
        Invoke-FabricKqlCommand -Command $command -Token $token | Out-Null

        # Verify row count after ingestion
        $verifyResult = Invoke-FabricKqlQuery -Query "$table | count" -Token $token
        $newCount     = 0
        if ($verifyResult -and $verifyResult.results -and $verifyResult.results.Count -gt 0) {
            $rows = $verifyResult.results[0].data
            if ($rows -and $rows.Count -gt 0) {
                $newCount = [int]$rows[0].Count
            }
        }

        Write-Host "  ✓ $table ($newCount rows)" -ForegroundColor Green
        $totalRows += $newCount
    }
    catch {
        $errors += "${table}: $($_.Exception.Message)"
        Write-Host "  ✗ $table — $($_.Exception.Message)" -ForegroundColor Red
    }
}

[PSCustomObject]@{
    TotalRows = $totalRows
    Errors    = $errors
}
