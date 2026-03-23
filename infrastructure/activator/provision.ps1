#!/usr/bin/env pwsh
# Get tokens and execute KQL schema extension + provision Activator

$ErrorActionPreference = "Stop"

$wsId = "7b7a88b0-8870-48df-b040-3843e587cb9a"
$kustoUri = "https://trd-ffprrd00faf5j0ujxf.z4.kusto.fabric.microsoft.com"
$dbName = "skynav-eventhouse"

Write-Host "=== Step 1: Getting tokens ==="
$fabricToken = az account get-access-token --resource "https://api.fabric.microsoft.com" --query accessToken -o tsv
$kustoToken = az account get-access-token --resource $kustoUri --query accessToken -o tsv
Write-Host "Fabric token: $($fabricToken.Length) chars"
Write-Host "Kusto token: $($kustoToken.Length) chars"

$fHeaders = @{ Authorization = "Bearer $fabricToken"; "Content-Type" = "application/json" }
$kHeaders = @{ Authorization = "Bearer $kustoToken"; "Content-Type" = "application/json" }

function Invoke-KustoMgmt {
    param([string]$csl)
    $body = @{ csl = $csl; db = $dbName } | ConvertTo-Json
    $r = Invoke-RestMethod -Uri "$kustoUri/v1/rest/mgmt" -Headers $kHeaders -Method Post -Body $body
    return $r
}

function Invoke-KustoQuery {
    param([string]$csl)
    $body = @{ csl = $csl; db = $dbName } | ConvertTo-Json
    $r = Invoke-RestMethod -Uri "$kustoUri/v1/rest/query" -Headers $kHeaders -Method Post -Body $body
    return $r
}

# === Step 2: Schema extension (battery_pct) ===
Write-Host "`n=== Step 2: Schema extension ==="
try {
    Invoke-KustoMgmt -csl ".alter-merge table balloon_telemetry (battery_pct: real)"
    Write-Host "OK: battery_pct column added/verified"
} catch {
    Write-Host "Schema ext error: $($_.ErrorDetails.Message)"
}

# === Step 3: Update mapping with battery_pct ===
Write-Host "`n=== Step 3: Update TelemetryMapping ==="
$mappingCmd = '.create-or-alter table balloon_telemetry ingestion json mapping "TelemetryMapping" ''[{"column":"balloon_id","path":"$.balloon_id","datatype":"string"},{"column":"timestamp","path":"$.timestamp","datatype":"datetime"},{"column":"latitude","path":"$.latitude","datatype":"real"},{"column":"longitude","path":"$.longitude","datatype":"real"},{"column":"altitude_m","path":"$.altitude_m","datatype":"real"},{"column":"heading_deg","path":"$.heading_deg","datatype":"real"},{"column":"speed_kmh","path":"$.speed_kmh","datatype":"real"},{"column":"wind_speed_kmh","path":"$.wind_speed_kmh","datatype":"real"},{"column":"wind_direction_deg","path":"$.wind_direction_deg","datatype":"real"},{"column":"temperature_c","path":"$.temperature_c","datatype":"real"},{"column":"propane_level_pct","path":"$.propane_level_pct","datatype":"real"},{"column":"passenger_count","path":"$.passenger_count","datatype":"int"},{"column":"flight_phase","path":"$.flight_phase","datatype":"string"},{"column":"pilot_name","path":"$.pilot_name","datatype":"string"},{"column":"battery_pct","path":"$.battery_pct","datatype":"real"}]'''
try {
    Invoke-KustoMgmt -csl $mappingCmd
    Write-Host "OK: TelemetryMapping updated with 15 fields"
} catch {
    Write-Host "Mapping error: $($_.ErrorDetails.Message)"
}

# === Step 4: Verify schema ===
Write-Host "`n=== Step 4: Verify schema ==="
try {
    $schema = Invoke-KustoQuery -csl "balloon_telemetry | getschema | where ColumnName == 'battery_pct'"
    $rows = $schema.Tables[0].Rows
    if ($rows.Count -gt 0) {
        Write-Host "OK: battery_pct column exists (type: $($rows[0][2]))"
    } else {
        Write-Host "WARNING: battery_pct column NOT found"
    }
} catch {
    Write-Host "Schema verify error: $($_.ErrorDetails.Message)"
}

# === Step 5: Create Activator/Reflex item ===
Write-Host "`n=== Step 5: Create Activator (Reflex) ==="
$existingReflex = $null
try {
    $resp = Invoke-RestMethod -Uri "https://api.fabric.microsoft.com/v1/workspaces/$wsId/items?type=Reflex" -Headers $fHeaders
    $existingReflex = $resp.value | Where-Object { $_.displayName -eq "skynav-activator" }
} catch {
    Write-Host "List error: $($_.ErrorDetails.Message)"
}

if ($existingReflex) {
    Write-Host "OK: Activator already exists (ID: $($existingReflex.id))"
    $reflexId = $existingReflex.id
} else {
    try {
        $body = @{ displayName = "skynav-activator"; description = "SkyNav fleet safety alert rules (5 rules: rapid descent, strong wind, restricted zone, low propane, low battery)" } | ConvertTo-Json
        $created = Invoke-RestMethod -Uri "https://api.fabric.microsoft.com/v1/workspaces/$wsId/reflexes" -Headers $fHeaders -Method Post -Body $body
        $reflexId = $created.id
        Write-Host "OK: Activator created (ID: $reflexId)"
    } catch {
        Write-Host "Create error: $($_.ErrorDetails.Message)"
        $reflexId = $null
    }
}

if ($reflexId) {
    Write-Host "`nActivator ID: $reflexId"
    Write-Host "Workspace: $wsId"
    Write-Host "Portal URL: https://app.fabric.microsoft.com/groups/$wsId/reflexes/$reflexId"
}

Write-Host "`n=== DONE ==="
