<#
.SYNOPSIS
    SkyNav 3D Fleet Viewer - Launcher (Windows PowerShell)
.DESCRIPTION
    Installs dependencies in a venv, loads .env config,
    and starts the CesiumJS 3D viewer with live telemetry.
#>
param(
    [int]    $FleetSize  = 0,
    [string] $Scenario   = "",
    [int]    $Port       = 0,
    [switch] $NoBrowser,
    [switch] $SkipInstall
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$ROOT     = Split-Path -Parent $MyInvocation.MyCommand.Path
$SRC_DIR  = Join-Path $ROOT "src"
$VENV_DIR = Join-Path $ROOT ".venv"
$ENV_FILE = Join-Path $ROOT ".env"

# --- Banner ---
Write-Host ""
Write-Host "  +======================================+" -ForegroundColor DarkYellow
Write-Host "  |   SkyNav 3D Fleet Viewer             |" -ForegroundColor DarkYellow
Write-Host "  +======================================+" -ForegroundColor DarkYellow
Write-Host ""

# --- Load .env ---
if (Test-Path $ENV_FILE) {
    Write-Host "[ENV] Loading $ENV_FILE" -ForegroundColor Cyan
    Get-Content $ENV_FILE | ForEach-Object {
        if ($_ -match '^\s*([^#][^=]+)=(.*)$') {
            $key = $Matches[1].Trim()
            $val = $Matches[2].Trim()
            [Environment]::SetEnvironmentVariable($key, $val, "Process")
        }
    }
} else {
    Write-Host "[WARN] No .env file found - using defaults" -ForegroundColor Yellow
}

# --- CLI overrides ---
if ($FleetSize -gt 0) {
    [Environment]::SetEnvironmentVariable("SKYNAV_FLEET_SIZE", $FleetSize, "Process")
    Write-Host "[CFG] Fleet size: $FleetSize" -ForegroundColor Cyan
}
if ($Scenario -ne "") {
    [Environment]::SetEnvironmentVariable("SKYNAV_SCENARIO", $Scenario, "Process")
    Write-Host "[CFG] Scenario: $Scenario" -ForegroundColor Cyan
}
if ($Port -gt 0) {
    [Environment]::SetEnvironmentVariable("SKYNAV_VIEWER_PORT", $Port, "Process")
    Write-Host "[CFG] Port: $Port" -ForegroundColor Cyan
}

$viewerPort = $env:SKYNAV_VIEWER_PORT
if (-not $viewerPort) { $viewerPort = "8080" }

# --- Summary ---
Write-Host ""
Write-Host "  Configuration:" -ForegroundColor White
Write-Host "    Fleet size : $(if ($env:SKYNAV_FLEET_SIZE) { $env:SKYNAV_FLEET_SIZE } else { 'from fleet.yaml' })" -ForegroundColor Gray
Write-Host "    Scenario   : $(if ($env:SKYNAV_SCENARIO) { $env:SKYNAV_SCENARIO } else { 'normal' })" -ForegroundColor Gray
Write-Host "    Port       : $viewerPort" -ForegroundColor Gray
Write-Host "    Event Hub  : $(if ($env:SKYNAV_EVENTHUB_CONNECTION_STRING) { 'Configured OK' } else { 'Not configured (console mode)' })" -ForegroundColor Gray
Write-Host "    Cesium     : $(if ($env:CESIUM_ION_TOKEN) { 'Token set OK' } else { 'No token (basic terrain)' })" -ForegroundColor Gray
Write-Host ""

# --- Virtual environment ---
if (-not $SkipInstall) {
    if (-not (Test-Path $VENV_DIR)) {
        Write-Host "[VENV] Creating virtual environment..." -ForegroundColor Cyan
        python -m venv $VENV_DIR
    }

    $activateScript = Join-Path $VENV_DIR "Scripts\Activate.ps1"
    . $activateScript

    Write-Host "[PIP] Installing dependencies..." -ForegroundColor Cyan
    python -m pip install --quiet --upgrade pip
    python -m pip install --quiet -r (Join-Path $SRC_DIR "requirements.txt")
    python -m pip install --quiet aiohttp python-dotenv
    Write-Host "[PIP] Dependencies OK" -ForegroundColor Green
} else {
    $activateScript = Join-Path $VENV_DIR "Scripts\Activate.ps1"
    if (Test-Path $activateScript) {
        . $activateScript
    }
}

# --- Launch ---
Write-Host "[RUN] Starting SkyNav 3D Viewer on http://localhost:$viewerPort" -ForegroundColor Green
Write-Host "      Press Ctrl+C to stop" -ForegroundColor DarkGray
Write-Host ""

if (-not $NoBrowser) {
    $url = "http://localhost:$viewerPort"
    Start-Job -ScriptBlock {
        Start-Sleep -Seconds 2
        Start-Process $using:url
    } | Out-Null
}

Set-Location $SRC_DIR
python -m viewer.server
