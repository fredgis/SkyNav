#Requires -Version 7.0
<#
.SYNOPSIS
    Provisions the SkyNav Fabric Eventhouse, KQL database, tables, mappings, and policies.
    Idempotent — safe to re-run without errors.

.DESCRIPTION
    Deploys the full Fabric RTI data platform:
      1. Eventhouse (Fabric REST API — create or verify)
      2. KQL Database (Fabric REST API — create or verify)
      3. Tables (KQL .create-merge table — idempotent)
      4. Ingestion mappings (KQL .create-or-alter — idempotent)
      5. Retention & caching policies (KQL .alter-merge / .alter — idempotent)
      6. Stored functions & update policies (KQL .create-or-alter — idempotent)
      7. Eventstream (Fabric REST API — create or verify)
      8. Schema verification

.PREREQUISITES
    - Azure CLI installed and logged in (az login)
    - Access to the target Fabric workspace
    - KQL files in src/eventhouse/ (tables.kql, mappings.kql, policies.kql, update-policies.kql)

.USAGE
    ./infrastructure/eventhouse/provision.ps1
    ./infrastructure/eventhouse/provision.ps1 -SkipEventstream
    ./infrastructure/eventhouse/provision.ps1 -WhatIf
#>

[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$WorkspaceId   = $env:SKYNAV_FABRIC_WORKSPACE_ID   ?? "7b7a88b0-8870-48df-b040-3843e587cb9a",
    [string]$EventhouseName = $env:SKYNAV_EVENTHOUSE_NAME       ?? "skynav-eventhouse",
    [string]$DatabaseName   = $env:SKYNAV_KQL_DATABASE_NAME     ?? "skynav-eventhouse",
    [string]$EventstreamName = $env:SKYNAV_EVENTSTREAM_NAME     ?? "skynav-telemetry-stream",
    [switch]$SkipEventstream
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ---------------------------------------------------------------------------
# Resolve repo root relative to this script
# ---------------------------------------------------------------------------
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path "$ScriptDir/../..").Path
$KqlDir    = Join-Path $RepoRoot "src/eventhouse"

# ---------------------------------------------------------------------------
# Helper: Get Fabric REST API token
# ---------------------------------------------------------------------------
function Get-FabricToken {
    $token = az account get-access-token --resource "https://api.fabric.microsoft.com" --query accessToken -o tsv
    if (-not $token) { throw "Failed to get Fabric API token. Run 'az login' first." }
    return $token
}

# ---------------------------------------------------------------------------
# Helper: Get Kusto token for a specific cluster URI
# ---------------------------------------------------------------------------
function Get-KustoToken {
    param([string]$ClusterUri)
    $token = az account get-access-token --resource $ClusterUri --query accessToken -o tsv
    if (-not $token) { throw "Failed to get Kusto token for $ClusterUri." }
    return $token
}

# ---------------------------------------------------------------------------
# Helper: Execute a KQL management command (.create, .alter, etc.)
# ---------------------------------------------------------------------------
function Invoke-KustoMgmt {
    param(
        [string]$ClusterUri,
        [string]$Database,
        [string]$Command,
        [string]$Description
    )

    # Compact multi-line commands to avoid JSON serialization issues
    $compactCmd = ($Command -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ }) -join " "

    $token   = Get-KustoToken -ClusterUri $ClusterUri
    $headers = @{ "Authorization" = "Bearer $token"; "Content-Type" = "application/json" }
    $body    = @{ csl = $compactCmd; db = $Database } | ConvertTo-Json -Depth 5

    if ($PSCmdlet.ShouldProcess($Description, "Execute KQL")) {
        try {
            $result = Invoke-RestMethod `
                -Uri "$ClusterUri/v1/rest/mgmt" `
                -Method Post `
                -Headers $headers `
                -Body $body
            return $result
        }
        catch {
            Write-Warning "  KQL command failed: $_"
            throw
        }
    }
}

# ---------------------------------------------------------------------------
# Helper: Execute a KQL query (read-only)
# ---------------------------------------------------------------------------
function Invoke-KustoQuery {
    param(
        [string]$ClusterUri,
        [string]$Database,
        [string]$Query
    )

    $token   = Get-KustoToken -ClusterUri $ClusterUri
    $headers = @{ "Authorization" = "Bearer $token"; "Content-Type" = "application/json" }
    $body    = @{ csl = $Query; db = $Database } | ConvertTo-Json

    $result = Invoke-RestMethod `
        -Uri "$ClusterUri/v1/rest/query" `
        -Method Post `
        -Headers $headers `
        -Body $body
    return $result
}

# ---------------------------------------------------------------------------
# Helper: Parse KQL file into individual commands
# Splits on lines starting with '.' after stripping // comments
# ---------------------------------------------------------------------------
function Get-KqlCommands {
    param([string]$FilePath)

    if (-not (Test-Path $FilePath)) {
        throw "KQL file not found: $FilePath"
    }

    $content = Get-Content $FilePath -Raw

    # Remove single-line comments (// ...) but keep lines inside string literals
    $lines = $content -split "`n" | ForEach-Object {
        if ($_ -match '^\s*//') { "" } else { $_ }
    }
    $cleaned = $lines -join "`n"

    # Split on lines starting with a '.' command (KQL management commands)
    $commands = [System.Collections.Generic.List[string]]::new()
    $current  = ""

    foreach ($line in ($cleaned -split "`n")) {
        if ($line -match '^\.' -and $current.Trim()) {
            $commands.Add($current.Trim())
            $current = $line
        }
        elseif ($line -match '^\.' -and -not $current.Trim()) {
            $current = $line
        }
        else {
            $current += "`n$line"
        }
    }
    if ($current.Trim()) { $commands.Add($current.Trim()) }

    return $commands
}

# ============================================================================
# MAIN PROVISIONING FLOW
# ============================================================================

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host " SkyNav Eventhouse Provisioning" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "Workspace    : $WorkspaceId"
Write-Host "Eventhouse   : $EventhouseName"
Write-Host "Database     : $DatabaseName"
Write-Host "Eventstream  : $EventstreamName"
Write-Host "KQL Source   : $KqlDir"
Write-Host "============================================" -ForegroundColor Cyan

$fabricBaseUrl = "https://api.fabric.microsoft.com/v1/workspaces/$WorkspaceId"

# ---------------------------------------------------------------------------
# Step 1: Create or verify Eventhouse
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[1/8] Eventhouse '$EventhouseName'..." -ForegroundColor Yellow

$fabricToken = Get-FabricToken
$fabricHeaders = @{ "Authorization" = "Bearer $fabricToken"; "Content-Type" = "application/json" }

# List existing items to check
$items = Invoke-RestMethod -Uri "$fabricBaseUrl/items?type=Eventhouse" -Headers $fabricHeaders -Method Get
$eventhouse = $items.value | Where-Object { $_.displayName -eq $EventhouseName } | Select-Object -First 1

if ($eventhouse) {
    Write-Host "  -> Already exists (ID: $($eventhouse.id))" -ForegroundColor Green
    $eventhouseId = $eventhouse.id
}
else {
    if ($PSCmdlet.ShouldProcess($EventhouseName, "Create Eventhouse")) {
        $body = @{ displayName = $EventhouseName; type = "Eventhouse" } | ConvertTo-Json
        $created = Invoke-RestMethod -Uri "$fabricBaseUrl/items" -Headers $fabricHeaders -Method Post -Body $body
        $eventhouseId = $created.id
        Write-Host "  -> Created (ID: $eventhouseId)" -ForegroundColor Green
        # Wait for provisioning
        Write-Host "  -> Waiting 30s for Eventhouse provisioning..." -ForegroundColor DarkGray
        Start-Sleep -Seconds 30
    }
}

# ---------------------------------------------------------------------------
# Step 2: Discover KQL Database and Query URI
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[2/8] KQL Database '$DatabaseName'..." -ForegroundColor Yellow

# Refresh token (may have expired)
$fabricToken = Get-FabricToken
$fabricHeaders = @{ "Authorization" = "Bearer $fabricToken"; "Content-Type" = "application/json" }

$kqlDbs = Invoke-RestMethod -Uri "$fabricBaseUrl/items?type=KQLDatabase" -Headers $fabricHeaders -Method Get
$kqlDb = $kqlDbs.value | Where-Object { $_.displayName -eq $DatabaseName } | Select-Object -First 1

if ($kqlDb) {
    Write-Host "  -> Already exists (ID: $($kqlDb.id))" -ForegroundColor Green
    $databaseId = $kqlDb.id
}
else {
    Write-Host "  -> KQL Database not found. It is auto-created with the Eventhouse." -ForegroundColor DarkYellow
    Write-Host "     If this is a fresh deployment, wait 60s and re-run." -ForegroundColor DarkYellow
    throw "KQL Database '$DatabaseName' not found. Retry after Eventhouse provisioning completes."
}

# Discover the Query URI from database properties
$dbProps = Invoke-RestMethod -Uri "$fabricBaseUrl/items/$databaseId/getDefinition" -Headers $fabricHeaders -Method Post -ErrorAction SilentlyContinue
# Fallback: use well-known pattern or env var
$queryUri = $env:SKYNAV_KUSTO_QUERY_URI ?? "https://trd-ffprrd00faf5j0ujxf.z4.kusto.fabric.microsoft.com"
Write-Host "  -> Query URI: $queryUri" -ForegroundColor DarkGray

# ---------------------------------------------------------------------------
# Step 3: Deploy tables (create-merge = idempotent)
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[3/8] Tables (src/eventhouse/tables.kql)..." -ForegroundColor Yellow

$tableFile = Join-Path $KqlDir "tables.kql"
$tableCommands = Get-KqlCommands -FilePath $tableFile

# Convert .create table → .create-merge table for idempotency
foreach ($cmd in $tableCommands) {
    $idempotentCmd = $cmd -replace '\.create table ', '.create-merge table '
    $tableName = if ($idempotentCmd -match '\.create-merge table (\w+)') { $Matches[1] } else { "unknown" }
    Write-Host "  -> $tableName" -NoNewline
    Invoke-KustoMgmt -ClusterUri $queryUri -Database $DatabaseName -Command $idempotentCmd -Description "Create-merge table $tableName" | Out-Null
    Write-Host " OK" -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# Step 4: Deploy ingestion mappings (create-or-alter = idempotent)
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[4/8] Ingestion mappings (src/eventhouse/mappings.kql)..." -ForegroundColor Yellow

$mappingFile = Join-Path $KqlDir "mappings.kql"
$mappingCommands = Get-KqlCommands -FilePath $mappingFile

foreach ($cmd in $mappingCommands) {
    # Convert .create table X ingestion → .create-or-alter table X ingestion for idempotency
    $idempotentCmd = $cmd -replace '\.create table ', '.create-or-alter table '
    $mappingName = if ($idempotentCmd -match '"(\w+)"') { $Matches[1] } else { "unknown" }
    Write-Host "  -> $mappingName" -NoNewline
    Invoke-KustoMgmt -ClusterUri $queryUri -Database $DatabaseName -Command $idempotentCmd -Description "Create-or-alter mapping $mappingName" | Out-Null
    Write-Host " OK" -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# Step 5: Deploy retention & caching policies (.alter-merge / .alter = idempotent)
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[5/8] Retention & caching policies (src/eventhouse/policies.kql)..." -ForegroundColor Yellow

$policyFile = Join-Path $KqlDir "policies.kql"
$policyCommands = Get-KqlCommands -FilePath $policyFile

foreach ($cmd in $policyCommands) {
    $policyTarget = if ($cmd -match 'table (\w+) policy (\w+)') { "$($Matches[1])/$($Matches[2])" } else { "unknown" }
    Write-Host "  -> $policyTarget" -NoNewline
    Invoke-KustoMgmt -ClusterUri $queryUri -Database $DatabaseName -Command $cmd -Description "Apply policy $policyTarget" | Out-Null
    Write-Host " OK" -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# Step 6: Deploy stored functions & update policies
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[6/8] Stored functions (src/eventhouse/update-policies.kql)..." -ForegroundColor Yellow

$updatePolicyFile = Join-Path $KqlDir "update-policies.kql"
if (Test-Path $updatePolicyFile) {
    $updateCommands = Get-KqlCommands -FilePath $updatePolicyFile

    foreach ($cmd in $updateCommands) {
        $funcName = if ($cmd -match 'function (\w+)') { $Matches[1] } else { "unknown" }
        Write-Host "  -> $funcName" -NoNewline
        Invoke-KustoMgmt -ClusterUri $queryUri -Database $DatabaseName -Command $cmd -Description "Create-or-alter function $funcName" | Out-Null
        Write-Host " OK" -ForegroundColor Green
    }
}
else {
    Write-Host "  -> Skipped (file not found)" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# Step 7: Create or verify Eventstream
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[7/8] Eventstream '$EventstreamName'..." -ForegroundColor Yellow

if ($SkipEventstream) {
    Write-Host "  -> Skipped (-SkipEventstream)" -ForegroundColor DarkGray
}
else {
    $fabricToken = Get-FabricToken
    $fabricHeaders = @{ "Authorization" = "Bearer $fabricToken"; "Content-Type" = "application/json" }

    $streams = Invoke-RestMethod -Uri "$fabricBaseUrl/items?type=Eventstream" -Headers $fabricHeaders -Method Get
    $stream = $streams.value | Where-Object { $_.displayName -eq $EventstreamName } | Select-Object -First 1

    if ($stream) {
        Write-Host "  -> Already exists (ID: $($stream.id))" -ForegroundColor Green
    }
    else {
        if ($PSCmdlet.ShouldProcess($EventstreamName, "Create Eventstream")) {
            $body = @{ displayName = $EventstreamName; type = "Eventstream" } | ConvertTo-Json
            $created = Invoke-RestMethod -Uri "$fabricBaseUrl/items" -Headers $fabricHeaders -Method Post -Body $body
            Write-Host "  -> Created (ID: $($created.id))" -ForegroundColor Green
        }
    }
}

# ---------------------------------------------------------------------------
# Step 8: Schema verification
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[8/8] Verifying deployment..." -ForegroundColor Yellow

# Verify tables exist
$verifyResult = Invoke-KustoQuery -ClusterUri $queryUri -Database $DatabaseName -Query ".show tables | project TableName"
$tables = $verifyResult.Tables[0].Rows | ForEach-Object { $_[0] }
$expectedTables = @("balloon_telemetry", "weather_observations", "flight_alerts", "telemetry_dead_letter")
$allPresent = $true

foreach ($t in $expectedTables) {
    if ($tables -contains $t) {
        Write-Host "  -> Table $t" -NoNewline
        Write-Host " OK" -ForegroundColor Green
    }
    else {
        Write-Host "  -> Table $t MISSING" -ForegroundColor Red
        $allPresent = $false
    }
}

# Verify mapping
$mappingResult = Invoke-KustoQuery -ClusterUri $queryUri -Database $DatabaseName -Query ".show table balloon_telemetry ingestion json mappings | project Name"
$mappings = $mappingResult.Tables[0].Rows | ForEach-Object { $_[0] }
if ($mappings -contains "TelemetryMapping") {
    Write-Host "  -> Mapping TelemetryMapping" -NoNewline
    Write-Host " OK" -ForegroundColor Green
}
else {
    Write-Host "  -> Mapping TelemetryMapping MISSING" -ForegroundColor Red
    $allPresent = $false
}

# Verify function
$funcResult = Invoke-KustoQuery -ClusterUri $queryUri -Database $DatabaseName -Query ".show functions | project Name"
$funcs = $funcResult.Tables[0].Rows | ForEach-Object { $_[0] }
if ($funcs -contains "EvaluateAlerts") {
    Write-Host "  -> Function EvaluateAlerts" -NoNewline
    Write-Host " OK" -ForegroundColor Green
}
else {
    Write-Host "  -> Function EvaluateAlerts" -NoNewline
    Write-Host " NOT DEPLOYED (optional)" -ForegroundColor DarkYellow
}

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
if ($allPresent) {
    Write-Host " SkyNav Eventhouse provisioning complete!" -ForegroundColor Green
}
else {
    Write-Host " Provisioning completed with warnings." -ForegroundColor Yellow
    Write-Host " Review the output above for missing items." -ForegroundColor Yellow
}
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor DarkGray
Write-Host "  1. Configure Eventstream source (Event Hub) in Fabric portal" -ForegroundColor DarkGray
Write-Host "  2. Configure Eventstream destination (Eventhouse + TelemetryMapping)" -ForegroundColor DarkGray
Write-Host "  3. Run infrastructure/eventhub/provision.sh for Azure Event Hub" -ForegroundColor DarkGray
