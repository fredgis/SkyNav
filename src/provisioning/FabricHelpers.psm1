# =============================================================================
# FabricHelpers.psm1 — Shared PowerShell helper functions for Fabric REST API
# =============================================================================
# Provides authentication and KQL command/query execution for SkyNav provisioning.
# Supports interactive login (Connect-AzAccount) and service principal auth
# via SKYNAV_FABRIC_CLIENT_ID / SKYNAV_FABRIC_CLIENT_SECRET / SKYNAV_FABRIC_TENANT_ID.
# =============================================================================

Set-StrictMode -Version Latest

function Assert-EnvironmentVariables {
    <#
    .SYNOPSIS
        Validates that all required SKYNAV_* environment variables are set.
    .DESCRIPTION
        Checks SKYNAV_FABRIC_WORKSPACE_ID and SKYNAV_FABRIC_DATABASE_ID are present.
        Fails with a clear error listing all missing variables.
    #>
    [CmdletBinding()]
    param()

    $required = @(
        'SKYNAV_FABRIC_WORKSPACE_ID',
        'SKYNAV_FABRIC_DATABASE_ID'
    )

    $missing = @()
    foreach ($var in $required) {
        $val = [System.Environment]::GetEnvironmentVariable($var)
        if ([string]::IsNullOrWhiteSpace($val)) {
            $missing += $var
        }
    }

    if ($missing.Count -gt 0) {
        $list = $missing -join ', '
        throw "Missing required environment variables: $list. See .env.template for details."
    }
}

function Get-FabricAccessToken {
    <#
    .SYNOPSIS
        Acquires an Azure AD bearer token for the Fabric REST API.
    .DESCRIPTION
        Uses service principal credentials if SKYNAV_FABRIC_CLIENT_ID,
        SKYNAV_FABRIC_CLIENT_SECRET, and SKYNAV_FABRIC_TENANT_ID are set.
        Otherwise falls back to interactive login via Connect-AzAccount.
    #>
    [CmdletBinding()]
    param()

    $clientId     = $env:SKYNAV_FABRIC_CLIENT_ID
    $clientSecret = $env:SKYNAV_FABRIC_CLIENT_SECRET
    $tenantId     = $env:SKYNAV_FABRIC_TENANT_ID

    if ($clientId -and $clientSecret -and $tenantId) {
        # Service principal authentication
        $secureSecret = ConvertTo-SecureString $clientSecret -AsPlainText -Force
        $credential   = [System.Management.Automation.PSCredential]::new($clientId, $secureSecret)
        Connect-AzAccount -ServicePrincipal -Credential $credential -Tenant $tenantId -ErrorAction Stop | Out-Null
    }
    else {
        # Interactive authentication — ensure user is logged in
        $context = Get-AzContext -ErrorAction SilentlyContinue
        if (-not $context) {
            Connect-AzAccount -ErrorAction Stop | Out-Null
        }
    }

    $token = (Get-AzAccessToken -ResourceUrl 'https://api.fabric.microsoft.com' -ErrorAction Stop).Token
    return $token
}

function Invoke-FabricKqlCommand {
    <#
    .SYNOPSIS
        Executes a KQL management command (.create-merge, .ingest inline, etc.)
        against a Fabric Eventhouse KQL database via the REST API.
    .PARAMETER Command
        The KQL management command text to execute.
    .PARAMETER Token
        Bearer token for authentication. If not provided, acquires one automatically.
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]
        [string]$Command,

        [Parameter()]
        [string]$Token
    )

    if (-not $Token) {
        $Token = Get-FabricAccessToken
    }

    $workspaceId = $env:SKYNAV_FABRIC_WORKSPACE_ID
    $databaseId  = $env:SKYNAV_FABRIC_DATABASE_ID

    $uri  = "https://api.fabric.microsoft.com/v1/workspaces/$workspaceId/kqlDatabases/$databaseId/executeCommand"
    $body = @{ command = $Command } | ConvertTo-Json -Depth 10

    $response = Invoke-RestMethod -Uri $uri -Method Post -Body $body `
        -ContentType 'application/json' `
        -Headers @{ Authorization = "Bearer $Token" } `
        -ErrorAction Stop

    return $response
}

function Invoke-FabricKqlQuery {
    <#
    .SYNOPSIS
        Executes a KQL query against a Fabric Eventhouse KQL database via the REST API.
    .PARAMETER Query
        The KQL query text to execute.
    .PARAMETER Token
        Bearer token for authentication. If not provided, acquires one automatically.
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]
        [string]$Query,

        [Parameter()]
        [string]$Token
    )

    if (-not $Token) {
        $Token = Get-FabricAccessToken
    }

    $workspaceId = $env:SKYNAV_FABRIC_WORKSPACE_ID
    $databaseId  = $env:SKYNAV_FABRIC_DATABASE_ID

    $uri  = "https://api.fabric.microsoft.com/v1/workspaces/$workspaceId/kqlDatabases/$databaseId/executeQuery"
    $body = @{ query = $Query } | ConvertTo-Json -Depth 10

    $response = Invoke-RestMethod -Uri $uri -Method Post -Body $body `
        -ContentType 'application/json' `
        -Headers @{ Authorization = "Bearer $Token" } `
        -ErrorAction Stop

    return $response
}

Export-ModuleMember -Function @(
    'Assert-EnvironmentVariables',
    'Get-FabricAccessToken',
    'Invoke-FabricKqlCommand',
    'Invoke-FabricKqlQuery'
)
