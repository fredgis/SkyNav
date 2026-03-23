#Requires -Version 7.0
<#
.SYNOPSIS
    Déploiement automatisé de SkyNav Fleet Manager sur Azure + Microsoft Fabric.

.DESCRIPTION
    Ce script automatise les 8 phases de déploiement :
      Phase 0 — Validation des pré-requis
      Phase 1 — Login Azure et contexte
      Phase 2 — Enregistrement Entra ID (App Registration)
      Phase 3 — Infrastructure Azure (RG, App Service, SWA, Managed Identity)
      Phase 4 — Configuration Custom Domain (DNS CNAME)
      Phase 5 — Build (Frontend, Backend, MCP Servers)
      Phase 6 — Configuration et déploiement Backend
      Phase 7 — Déploiement Frontend (Static Web App)
      Phase 8 — Build et génération du package NuGet

    Étapes MANUELLES post-script :
      - Grant KQL Viewer role pour la Managed Identity (commande KQL)
      - Grant Fabric Workspace Member/Contributor role pour la Managed Identity (Ontology API)
      - Upload du NuGet dans Fabric Admin Portal
      - Activation du workload dans Fabric Capacity Settings
      - (Optionnel) Configuration Fabric Activator webhook

.PARAMETER ResourceGroup
    Nom du resource group Azure (défaut: rg-skynav-agent)

.PARAMETER Location
    Région Azure (défaut: westeurope)

.PARAMETER AppServicePlan
    Nom du App Service Plan (défaut: plan-skynav-agent)

.PARAMETER BackendAppName
    Nom de l'App Service backend — détermine l'URL {name}.azurewebsites.net

.PARAMETER SwaName
    Nom de la Static Web App frontend

.PARAMETER CustomDomain
    Domaine custom vérifié dans Entra ID (requis pour Fabric workloads)

.PARAMETER EntraAppName
    Nom de l'app registration dans Entra ID

.PARAMETER EventhouseClusterUrl
    URL du cluster KQL Eventhouse (REQUIS)

.PARAMETER EventhouseDatabase
    Nom de la base KQL Eventhouse (REQUIS)

.PARAMETER OntologyApiUrl
    URL de l'API Fabric IQ (REQUIS)

.PARAMETER OntologyName
    Nom de l'ontologie Fabric IQ (REQUIS)

.PARAMETER AzureOpenAIEndpoint
    Endpoint Azure OpenAI (REQUIS — ex: https://fgiai.cognitiveservices.azure.com)

.PARAMETER AzureOpenAIModel
    Nom du déploiement / modèle Azure OpenAI (défaut: gpt-5.2)

.PARAMETER RepoRoot
    Chemin local du repo SkyNav cloné

.PARAMETER NuGetVersion
    Version du package NuGet à générer

.PARAMETER Only
    Mode redéploiement ciblé. Exécute uniquement le build + deploy du composant choisi.
    Valeurs : "frontend", "backend", "backend-quick", "nuget", "all" (défaut).
    - "backend" : full deploy (dist + node_modules + MCP servers, --clean true)
    - "backend-quick" : code-only deploy (dist/ only, no --clean — keeps node_modules on server)
    Nécessite que l'infra Azure existe déjà (déploiement initial fait).

.EXAMPLE
    .\deploy-skynav.ps1 `
        -EventhouseClusterUrl "https://mycluster.westeurope.kusto.data.microsoft.com" `
        -EventhouseDatabase "my_telemetry_db" `
        -OntologyApiUrl "https://api.fabric.microsoft.com/v1/workspaces/abc-123/iq" `
        -OntologyName "My_Fleet_Ontology" `
        -RepoRoot "C:\repos\SkyNav"

.EXAMPLE
    # Redéployer uniquement le frontend après un changement UI
    .\deploy-skynav.ps1 -Only frontend

.EXAMPLE
    # Redéployer uniquement le backend + MCP servers (full — avec node_modules)
    .\deploy-skynav.ps1 -Only backend

.EXAMPLE
    # Quick redeploy backend (code changes only — no dependency changes)
    .\deploy-skynav.ps1 -Only backend-quick

.EXAMPLE
    # Regénérer uniquement le package NuGet
    .\deploy-skynav.ps1 -Only nuget

.NOTES
    Auteur  : fredgis + Copilot
    Branche : 006-SkyNav-Agent
    Licence : MIT
    Doc     : specs/006-skynav-agent/deployment_via_pshell.md
#>

# ═══════════════════════════════════════════════════════════════
# PARAMÈTRES
# ═══════════════════════════════════════════════════════════════
param(
    [string]$ResourceGroup        = "rg-skynav-agent",
    [string]$Location             = "westeurope",
    [string]$AppServicePlan       = "plan-skynav-agent",
    [string]$BackendAppName       = "skynav-agent-backend",
    [string]$SwaName              = "skynav-agent-frontend",
    [string]$CustomDomain         = "skynav.fredgis.com",
    [string]$EntraAppName         = "SkyNav Fleet Manager",

    [string]$EventhouseClusterUrl = "",

    [string]$EventhouseDatabase   = "",

    [string]$OntologyApiUrl       = "",

    [string]$OntologyName         = "",

    [string]$AzureOpenAIEndpoint  = "",

    [string]$AzureOpenAIModel     = "gpt-5.2",

    [string]$RepoRoot             = (Split-Path $PSScriptRoot -Parent | Split-Path -Parent),
    [string]$NuGetVersion         = "1.0.0",

    [ValidateSet("all", "frontend", "backend", "backend-quick", "nuget")]
    [string]$Only                 = "all"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$AllowedManifestAssetExtensions = @(".png", ".jpg", ".jpeg")
$MaxManifestAssetBytes = 1572864

# ═══════════════════════════════════════════════════════════════
# HELPERS
# ═══════════════════════════════════════════════════════════════
function Write-Phase  { param([string]$n, [string]$t) Write-Host "`n$('═' * 65)" -ForegroundColor Cyan; Write-Host "  Phase $n — $t" -ForegroundColor Cyan; Write-Host "$('═' * 65)" -ForegroundColor Cyan }
function Write-Step   { param([string]$t) Write-Host "  → $t" -ForegroundColor Green }
function Write-Warn   { param([string]$t) Write-Host "  ⚠ $t" -ForegroundColor Yellow }
function Write-Err    { param([string]$t) Write-Host "  ✖ $t" -ForegroundColor Red }
function Write-Ok     { param([string]$t) Write-Host "  ✔ $t" -ForegroundColor Green }

function Assert-Command {
    param([string]$Cmd, [string]$Label)
    if (-not (Get-Command $Cmd -ErrorAction SilentlyContinue)) {
        Write-Err "$Label introuvable ($Cmd). Installez-le avant de continuer."
        exit 1
    }
}

function Assert-ExitCode {
    param([string]$Context)
    if ($LASTEXITCODE -ne 0) {
        Write-Err "$Context (exit code $LASTEXITCODE)"
        exit 1
    }
}

function Get-ManifestJsonStrings {
    param($Value)

    if ($null -eq $Value) {
        return @()
    }

    if ($Value -is [string]) {
        return @($Value)
    }

    $results = @()

    if ($Value -is [System.Collections.IEnumerable] -and -not ($Value -is [string])) {
        foreach ($item in $Value) {
            $results += Get-ManifestJsonStrings -Value $item
        }
        return $results
    }

    if ($Value.PSObject -and $Value.PSObject.Properties.Count -gt 0) {
        foreach ($prop in $Value.PSObject.Properties) {
            $results += Get-ManifestJsonStrings -Value $prop.Value
        }
    }

    return $results
}

function Test-ValidManifestVideoUrl {
    param([string]$Url)

    if ([string]::IsNullOrWhiteSpace($Url)) {
        return $false
    }

    return (
        $Url -match '^https://(www\.)?youtube\.com/embed/[^/?#]+' -or
        $Url -match '^https://player\.vimeo\.com/video/\d+'
    )
}

function Assert-ManifestPackagingInputs {
    param(
        [string]$ManifestRoot,
        [string]$ItemsRoot
    )

    $assetsSourceDir = Join-Path $ManifestRoot "assets"
    if (-not (Test-Path $assetsSourceDir)) {
        Write-Warn "Dossier assets/ absent — le NuGet n'aura pas d'icône"
        return
    }

    $jsonFiles = @((Join-Path $ManifestRoot "Product.json"))
    if (Test-Path $ItemsRoot) {
        $jsonFiles += Get-ChildItem $ItemsRoot -Recurse -Filter "*.json" | Select-Object -ExpandProperty FullName
    }

    foreach ($jsonPath in $jsonFiles) {
        $json = Get-Content $jsonPath -Raw | ConvertFrom-Json
        $assetReferences = Get-ManifestJsonStrings -Value $json |
            Where-Object { $_ -is [string] -and $_ -like 'assets/*' } |
            Sort-Object -Unique

        foreach ($assetReference in $assetReferences) {
            $assetName = [System.IO.Path]::GetFileName($assetReference)
            $assetPath = Join-Path $assetsSourceDir $assetName

            if (-not (Test-Path $assetPath)) {
                Write-Err "Manifest asset manquant : '$assetReference' référencé par $(Split-Path $jsonPath -Leaf)"
                throw "Manifest packaging validation failed"
            }

            $assetFile = Get-Item $assetPath
            $assetExtension = $assetFile.Extension.ToLowerInvariant()

            if ($assetExtension -notin $AllowedManifestAssetExtensions) {
                Write-Err "Asset non supporté pour Fabric : '$assetReference' (extensions autorisées : .png, .jpg, .jpeg)"
                throw "Manifest packaging validation failed"
            }

            if ($assetFile.Length -gt $MaxManifestAssetBytes) {
                Write-Err "Asset trop volumineux pour Fabric : '$assetReference' ($($assetFile.Length) bytes > $MaxManifestAssetBytes)"
                throw "Manifest packaging validation failed"
            }
        }

        if (
            ($json.PSObject.Properties.Name -contains "productDetail") -and
            $json.productDetail.slideMedia
        ) {
            foreach ($media in $json.productDetail.slideMedia) {
                if (($null -ne $media.mediaType) -and ([int]$media.mediaType -eq 1)) {
                    $videoUrl = [string]$media.source
                    if (-not (Test-ValidManifestVideoUrl -Url $videoUrl)) {
                        Write-Err "URL vidéo invalide dans Product.json : $videoUrl. Utilisez une URL embed YouTube ou Vimeo."
                        throw "Manifest packaging validation failed"
                    }
                }
            }
        }
    }

    $unsupportedAssets = Get-ChildItem $assetsSourceDir -File |
        Where-Object { $_.Extension.ToLowerInvariant() -notin $AllowedManifestAssetExtensions }

    if ($unsupportedAssets) {
        $unsupportedNames = ($unsupportedAssets | Select-Object -ExpandProperty Name) -join ", "
        Write-Warn "Assets ignorés pour le package (non supportés par Fabric) : $unsupportedNames"
    }
}

# ═══════════════════════════════════════════════════════════════
# MODE ROUTING — Déploiement complet vs ciblé
# ═══════════════════════════════════════════════════════════════
$FullDeploy = ($Only -eq "all")

if (-not $FullDeploy) {
    Write-Host ""
    Write-Host "  ┌──────────────────────────────────────────────┐" -ForegroundColor Magenta
    Write-Host "  │  MODE REDÉPLOIEMENT CIBLÉ : $($Only.ToUpper().PadRight(17))│" -ForegroundColor Magenta
    Write-Host "  │  L'infra Azure doit déjà exister.            │" -ForegroundColor Magenta
    Write-Host "  └──────────────────────────────────────────────┘" -ForegroundColor Magenta
}

# Valider les paramètres Fabric uniquement en déploiement complet
if ($FullDeploy) {
    if ([string]::IsNullOrWhiteSpace($EventhouseClusterUrl)) {
        Write-Err "-EventhouseClusterUrl est requis pour un déploiement complet"; exit 1
    }
    if ([string]::IsNullOrWhiteSpace($EventhouseDatabase)) {
        Write-Err "-EventhouseDatabase est requis pour un déploiement complet"; exit 1
    }
    if ([string]::IsNullOrWhiteSpace($OntologyApiUrl)) {
        Write-Err "-OntologyApiUrl est requis pour un déploiement complet"; exit 1
    }
    if ([string]::IsNullOrWhiteSpace($OntologyName)) {
        Write-Err "-OntologyName est requis pour un déploiement complet"; exit 1
    }
}

# ═══════════════════════════════════════════════════════════════
# PHASE 0 — VALIDATION DES PRÉ-REQUIS
# ═══════════════════════════════════════════════════════════════
Write-Phase "0" "Validation des pré-requis"

Assert-Command "node" "Node.js"
Assert-Command "npm"  "npm"
Assert-Command "az"   "Azure CLI"
Assert-Command "git"  "Git"

$nodeVersion = (node --version).Replace("v","")
if ([version]$nodeVersion -lt [version]"20.0.0") {
    Write-Err "Node.js 20+ requis (actuel: $nodeVersion)"; exit 1
}
Write-Ok "Node.js $nodeVersion"

if ($PSVersionTable.PSVersion.Major -lt 7) {
    Write-Err "PowerShell 7+ requis (actuel: $($PSVersionTable.PSVersion))"; exit 1
}
Write-Ok "PowerShell $($PSVersionTable.PSVersion)"

if (-not (Test-Path "$RepoRoot\src\Workload")) {
    Write-Err "Repo introuvable à $RepoRoot — vérifiez le paramètre -RepoRoot"; exit 1
}
Write-Ok "Repo : $RepoRoot"
Write-Ok "Paramètres Fabric validés"

# ═══════════════════════════════════════════════════════════════
# PHASE 1 — LOGIN AZURE
# ═══════════════════════════════════════════════════════════════
Write-Phase "1" "Login Azure"

$account = az account show 2>$null | ConvertFrom-Json
if (-not $account) {
    Write-Step "Connexion Azure requise — ouverture du navigateur..."
    az login
    $account = az account show | ConvertFrom-Json
}
$TENANT_ID       = $account.tenantId
$SUBSCRIPTION_ID = $account.id
Write-Ok "Connecté    : $($account.user.name)"
Write-Ok "Tenant      : $TENANT_ID"
Write-Ok "Subscription: $SUBSCRIPTION_ID ($($account.name))"

# ═══════════════════════════════════════════════════════════════
# PHASE 2 — ENTRA ID APP REGISTRATION (full deploy only)
# ═══════════════════════════════════════════════════════════════
if ($FullDeploy) {
Write-Phase "2" "Entra ID App Registration"

# 2.1 — Créer ou récupérer l'app
Write-Step "Recherche de l'app '$EntraAppName'..."
$existingApp = az ad app list --display-name $EntraAppName --query "[0]" 2>$null | ConvertFrom-Json

if ($existingApp) {
    $AAD_CLIENT_ID = $existingApp.appId
    Write-Ok "App existante : $AAD_CLIENT_ID"
} else {
    Write-Step "Création de l'app Entra ID (multitenant, SPA)..."
    $newApp = az ad app create `
        --display-name $EntraAppName `
        --sign-in-audience AzureADMultipleOrgs `
        --enable-id-token-issuance true `
        --enable-access-token-issuance true `
        --public-client-redirect-uris "http://localhost:60006/close" `
        2>$null | ConvertFrom-Json
    $AAD_CLIENT_ID = $newApp.appId
    Write-Ok "App créée : $AAD_CLIENT_ID"
}

# 2.2 — Redirect URIs SPA
Write-Step "Configuration des Redirect URIs SPA..."
$redirectUris = @(
    "http://localhost:60006/close",
    "https://app.powerbi.com/workloadSignIn/$TENANT_ID/Org.SkyNavAgent",
    "https://app.fabric.microsoft.com/workloadSignIn/$TENANT_ID/Org.SkyNavAgent",
    "https://$CustomDomain/close"
)
$spaConfig = @{ redirectUris = $redirectUris } | ConvertTo-Json -Compress
az ad app update --id $AAD_CLIENT_ID --set "spa=$spaConfig" 2>$null
az ad app update --id $AAD_CLIENT_ID --set "isFallbackPublicClient=true" 2>$null
Write-Ok "Redirect URIs configurées ($($redirectUris.Count) URIs)"

# 2.3 — Permissions Power BI Service (delegated)
Write-Step "Ajout des permissions Power BI Service..."
$PBI_API = "00000009-0000-0000-c000-000000000000"
$pbiSp = az ad sp list --filter "displayName eq 'Power BI Service'" `
    --query "[0].oauth2PermissionScopes" 2>$null | ConvertFrom-Json

if ($pbiSp) {
    $wsRead   = ($pbiSp | Where-Object { $_.value -eq 'Workspace.Read.All' }).id
    $itemRead = ($pbiSp | Where-Object { $_.value -eq 'Item.Read.All' }).id
    $itemRW   = ($pbiSp | Where-Object { $_.value -eq 'Item.ReadWrite.All' }).id

    $perms = @()
    if ($wsRead)   { $perms += "$wsRead=Scope" }
    if ($itemRead) { $perms += "$itemRead=Scope" }
    if ($itemRW)   { $perms += "$itemRW=Scope" }

    if ($perms.Count -gt 0) {
        az ad app permission add --id $AAD_CLIENT_ID --api $PBI_API --api-permissions @perms 2>$null
        Write-Ok "Permissions : Workspace.Read.All, Item.Read.All, Item.ReadWrite.All"
    }

    Write-Step "Grant admin consent..."
    az ad app permission admin-consent --id $AAD_CLIENT_ID 2>$null
    Write-Ok "Admin consent accordé"
} else {
    Write-Warn "Service Principal 'Power BI Service' introuvable — permissions à ajouter manuellement"
}

# 2.4 — Service Principal
$sp = az ad sp list --filter "appId eq '$AAD_CLIENT_ID'" --query "[0].id" -o tsv 2>$null
if ([string]::IsNullOrWhiteSpace($sp)) {
    Write-Step "Création du Service Principal..."
    az ad sp create --id $AAD_CLIENT_ID 2>$null | Out-Null
    Write-Ok "Service Principal créé"
}

Write-Host ""
Write-Host "  ┌─────────────────────────────────────────────────────────┐" -ForegroundColor Magenta
Write-Host "  │  AAD_CLIENT_ID = $AAD_CLIENT_ID" -ForegroundColor Magenta
Write-Host "  │  TENANT_ID     = $TENANT_ID" -ForegroundColor Magenta
Write-Host "  └─────────────────────────────────────────────────────────┘" -ForegroundColor Magenta

} # end Phase 2

# ═══════════════════════════════════════════════════════════════
# PHASE 3 — INFRASTRUCTURE AZURE (full deploy only)
# ═══════════════════════════════════════════════════════════════
if ($FullDeploy) {
Write-Phase "3" "Infrastructure Azure"

# 3.1 — Resource Group
Write-Step "Resource Group '$ResourceGroup' ($Location)..."
az group create --name $ResourceGroup --location $Location -o none
Write-Ok "Resource Group créé"

# 3.2 — App Service Plan
Write-Step "App Service Plan '$AppServicePlan' (P2v3, Linux)..."
az appservice plan create `
    --name $AppServicePlan `
    --resource-group $ResourceGroup `
    --sku P2v3 --is-linux `
    -o none
Write-Ok "App Service Plan créé"

# 3.3 — App Service (Backend)
Write-Step "App Service '$BackendAppName' (Node 20 LTS)..."
az webapp create `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --plan $AppServicePlan `
    --runtime "NODE:20-lts" `
    -o none
Write-Ok "Backend → https://$BackendAppName.azurewebsites.net"

# 3.4 — Managed Identity
Write-Step "Managed Identity (system-assigned)..."
$identity = az webapp identity assign `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    2>$null | ConvertFrom-Json
$MI_PRINCIPAL_ID = $identity.principalId
Write-Ok "Managed Identity — Principal ID : $MI_PRINCIPAL_ID"

# 3.4b — Cognitive Services User role for Azure OpenAI (Managed Identity auth)
if ($AzureOpenAIEndpoint) {
    Write-Step "Attribution rôle 'Cognitive Services User' sur Azure OpenAI..."
    $aoaiResourceName = ([Uri]$AzureOpenAIEndpoint).Host.Split('.')[0]
    $aoaiResource = az cognitiveservices account list --query "[?name=='$aoaiResourceName']" -o json 2>$null | ConvertFrom-Json
    if ($aoaiResource -and $aoaiResource.Count -gt 0) {
        az role assignment create `
            --role "Cognitive Services User" `
            --assignee-object-id $MI_PRINCIPAL_ID `
            --assignee-principal-type ServicePrincipal `
            --scope $aoaiResource[0].id `
            -o none 2>$null
        Write-Ok "Rôle 'Cognitive Services User' attribué sur $aoaiResourceName"
    } else {
        Write-Warn "Ressource Azure OpenAI '$aoaiResourceName' non trouvée — attribuez le rôle manuellement"
    }
} else {
    Write-Warn "AzureOpenAIEndpoint non fourni — rôle Cognitive Services User non attribué"
}

# 3.5 — Static Web App
Write-Step "Static Web App '$SwaName' (Standard)..."
az staticwebapp create `
    --name $SwaName `
    --resource-group $ResourceGroup `
    --location $Location `
    --sku Standard `
    -o none 2>$null
Write-Ok "Static Web App créée"

# 3.6 — Hostname par défaut
$swaHostname = az staticwebapp show `
    --name $SwaName `
    --resource-group $ResourceGroup `
    --query "defaultHostname" -o tsv
Write-Ok "SWA hostname : $swaHostname"

} # end Phase 3

# ═══════════════════════════════════════════════════════════════
# PHASE 4 — CUSTOM DOMAIN (full deploy only)
# ═══════════════════════════════════════════════════════════════
if ($FullDeploy) {
Write-Phase "4" "Custom Domain"

Write-Host ""
Write-Host "  ┌──────────────────────────────────────────────────────────────┐" -ForegroundColor Yellow
Write-Host "  │  ACTION DNS REQUISE                                          │" -ForegroundColor Yellow
Write-Host "  │                                                              │" -ForegroundColor Yellow
Write-Host "  │  Ajoutez un enregistrement CNAME dans votre DNS :           │" -ForegroundColor Yellow
Write-Host "  │    $CustomDomain  →  $swaHostname" -ForegroundColor White
Write-Host "  │                                                              │" -ForegroundColor Yellow
Write-Host "  │  Si ce CNAME est DÉJÀ en place, continuez.                  │" -ForegroundColor Yellow
Write-Host "  └──────────────────────────────────────────────────────────────┘" -ForegroundColor Yellow
Write-Host ""

$dnsReady = Read-Host "  Le CNAME est-il en place ? (o/n)"
if ($dnsReady -match "^[oOyY]") {
    Write-Step "Ajout du custom domain sur la Static Web App..."
    az staticwebapp hostname set `
        --name $SwaName `
        --resource-group $ResourceGroup `
        --hostname $CustomDomain `
        -o none 2>$null
    Write-Ok "Custom domain $CustomDomain configuré sur SWA"
} else {
    Write-Warn "Custom domain ignoré — à configurer manuellement après mise en place du CNAME :"
    Write-Warn "  az staticwebapp hostname set --name $SwaName --resource-group $ResourceGroup --hostname $CustomDomain"
}

} # end Phase 4

# ═══════════════════════════════════════════════════════════════
# PHASE 5 — BUILD (conditionnel selon -Only)
# ═══════════════════════════════════════════════════════════════
$buildMcp      = $FullDeploy -or ($Only -eq "backend")
$buildBackend  = $FullDeploy -or ($Only -eq "backend") -or ($Only -eq "backend-quick")
$buildFrontend = $FullDeploy -or ($Only -eq "frontend") -or ($Only -eq "nuget")

if ($buildMcp -or $buildBackend -or $buildFrontend) {
    $scope = if ($FullDeploy) { "MCP + Backend + Frontend" } else { $Only }
    Write-Phase "5" "Build ($scope)"

    Push-Location $RepoRoot

    # 5.1 — MCP Servers (doit être buildé avant Backend car spawned via stdio)
    if ($buildMcp) {
        Write-Step "Build MCP Servers..."
        Push-Location "src\mcp-servers"
        npm install --loglevel error 2>&1 | Out-Null
        npm run build
        Assert-ExitCode "Build MCP Servers échoué"
        Write-Ok "MCP Servers buildés"
        Pop-Location
    }

    # 5.2 — Backend
    if ($buildBackend) {
        Write-Step "Build Backend..."
        Push-Location "src\Workload\Backend"
        npm install --loglevel error 2>&1 | Out-Null
        npm run build
        Assert-ExitCode "Build Backend échoué"
        Write-Ok "Backend buildé"
        Pop-Location
    }

    # 5.3 — Frontend
    if ($buildFrontend) {
        Write-Step "Build Frontend (VITE_API_URL → https://$BackendAppName.azurewebsites.net)..."
        Push-Location "src\Workload\Frontend"
        $env:VITE_API_URL = "https://$BackendAppName.azurewebsites.net"
        "VITE_API_URL=https://$BackendAppName.azurewebsites.net" | Set-Content ".env.production" -Force
        npm install --loglevel error 2>&1 | Out-Null
        npm run build
        Assert-ExitCode "Build Frontend échoué"
        Write-Ok "Frontend buildé"
        Pop-Location
    }

    Pop-Location
}

# ═══════════════════════════════════════════════════════════════
# PHASE 6 — CONFIGURATION ET DÉPLOIEMENT BACKEND
# ═══════════════════════════════════════════════════════════════
if ($FullDeploy -or $Only -eq "backend" -or $Only -eq "backend-quick") {
Write-Phase "6" "Déploiement Backend"

# En mode ciblé, pas de re-génération du secret ni des env vars
if ($FullDeploy) {
# 6.1 — Générer le webhook secret
$WEBHOOK_SECRET = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })
Write-Step "Webhook HMAC secret généré (64 hex chars)"

# 6.2 — Variables d'environnement
Write-Step "Configuration des variables d'environnement (13 vars)..."
az webapp config appsettings set `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --settings `
        SCM_DO_BUILD_DURING_DEPLOYMENT=false `
        NODE_ENV=development `
        PORT=8080 `
        SKYNAV_EVENTHOUSE_CLUSTER_URL="$EventhouseClusterUrl" `
        SKYNAV_EVENTHOUSE_DATABASE="$EventhouseDatabase" `
        SKYNAV_ONTOLOGY_API_URL="$OntologyApiUrl" `
        SKYNAV_ONTOLOGY_NAME="$OntologyName" `
        SKYNAV_AAD_CLIENT_ID="$AAD_CLIENT_ID" `
        SKYNAV_AAD_TENANT_ID="$TENANT_ID" `
        SKYNAV_WEBHOOK_SECRET="$WEBHOOK_SECRET" `
        SKYNAV_DOMAIN="$CustomDomain" `
        SKYNAV_AZURE_OPENAI_ENDPOINT="$AzureOpenAIEndpoint" `
        SKYNAV_AZURE_OPENAI_MODEL="$AzureOpenAIModel" `
    -o none
Write-Ok "Variables d'environnement configurées"

# 6.3 — Startup command
Write-Step "Configuration startup command..."
az webapp config set `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --startup-file "node dist/index.js" `
    -o none
Write-Ok "Startup command : node dist/index.js"

# 6.4 — Mettre à jour WorkloadManifest.xml
Write-Step "Mise à jour WorkloadManifest.xml (AppId + Frontend URL)..."
$manifestPath = Join-Path $RepoRoot "src\Workload\Manifest\WorkloadManifest.xml"
$manifestContent = Get-Content $manifestPath -Raw
# Replace placeholder or existing AppId with the one from Entra ID registration
$manifestContent = $manifestContent -replace '<AppId>[^<]+</AppId>', "<AppId>$AAD_CLIENT_ID</AppId>"
$manifestContent = $manifestContent -replace '<Url>[^<]+</Url>', "<Url>https://$CustomDomain</Url>"
Set-Content $manifestPath $manifestContent -NoNewline
Write-Ok "Manifest mis à jour (AppId=$AAD_CLIENT_ID, Frontend=https://$CustomDomain)"
} else {
    Write-Step "Mode ciblé — les env vars et le manifest ne sont pas modifiés"
}

if ($Only -eq "backend-quick") {
    # ── Quick deploy: all code except node_modules (no --clean) ──
    Write-Step "Quick deploy — code changes only (no node_modules)..."
    $backendZip = Join-Path $env:TEMP "skynav-backend-quick.zip"
    $backendSrc = Join-Path $RepoRoot "src\Workload\Backend"
    $srcRoot    = Join-Path $RepoRoot "src"
    $tempQuick  = Join-Path $env:TEMP "skynav-quick-staging"
    if (Test-Path $backendZip)  { Remove-Item $backendZip }
    if (Test-Path $tempQuick)   { Remove-Item $tempQuick -Recurse -Force }
    New-Item $tempQuick -ItemType Directory -Force | Out-Null

    # Compiled backend
    robocopy "$backendSrc\dist" "$tempQuick\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    Copy-Item "$backendSrc\package.json" "$tempQuick\package.json"

    # MCP servers (backend spawns them as child processes)
    $mcpSrc = Join-Path $srcRoot "mcp-servers"
    New-Item "$tempQuick\mcp-servers" -ItemType Directory -Force | Out-Null
    robocopy "$mcpSrc\dist" "$tempQuick\mcp-servers\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    Copy-Item "$mcpSrc\package.json" "$tempQuick\mcp-servers\package.json"

    # Shared types + configs
    robocopy (Join-Path $srcRoot "shared") "$tempQuick\shared" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    $mcpJson = Join-Path $srcRoot "mcp.json"
    if (Test-Path $mcpJson) { Copy-Item $mcpJson "$tempQuick\mcp.json" }
    $agentsMd = Join-Path $srcRoot "AGENTS.md"
    if (Test-Path $agentsMd) { Copy-Item $agentsMd "$tempQuick\AGENTS.md" }

    Push-Location $tempQuick
    tar -cf $backendZip --format=zip .
    Pop-Location
    Remove-Item $tempQuick -Recurse -Force
    $zipSize = [math]::Round((Get-Item $backendZip).Length / 1KB, 0)
    Write-Ok "Quick ZIP : $backendZip ($zipSize KB)"

    Write-Step "Déploiement sur App Service (quick — sans --clean)..."
    az webapp deploy `
        --name $BackendAppName `
        --resource-group $ResourceGroup `
        --src-path $backendZip `
        --type zip `
        -o none
    Remove-Item $backendZip -ErrorAction SilentlyContinue
    Write-Ok "Backend déployé (quick) → https://$BackendAppName.azurewebsites.net"
} else {
    # ── Full deploy: dist/ + node_modules + MCP servers ──
    # 6.5 — Package ZIP Backend
    Write-Step "Création du package Backend (full — inclut node_modules)..."
    $backendZip  = Join-Path $env:TEMP "skynav-backend-deploy.zip"
    $tempDeploy  = Join-Path $env:TEMP "skynav-deploy-staging"
    if (Test-Path $backendZip)  { Remove-Item $backendZip }
    if (Test-Path $tempDeploy)  { Remove-Item $tempDeploy -Recurse -Force }
    New-Item $tempDeploy -ItemType Directory -Force | Out-Null

    $backendSrc = Join-Path $RepoRoot "src\Workload\Backend"
    robocopy "$backendSrc\dist"         "$tempDeploy\dist"         /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    robocopy "$backendSrc\node_modules" "$tempDeploy\node_modules" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    Copy-Item "$backendSrc\package.json" "$tempDeploy\package.json"

    $mcpSrc  = Join-Path $RepoRoot "src\mcp-servers"
    $mcpDest = Join-Path $tempDeploy "mcp-servers"
    New-Item $mcpDest -ItemType Directory -Force | Out-Null
    robocopy "$mcpSrc\dist" "$mcpDest\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    Copy-Item "$mcpSrc\package.json" "$mcpDest\package.json"

    $sharedSrc = Join-Path $RepoRoot "src\shared"
    if (Test-Path $sharedSrc) {
        robocopy $sharedSrc "$tempDeploy\shared" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    }
    $mcpJson = Join-Path $RepoRoot "src\mcp.json"
    if (Test-Path $mcpJson) {
        Copy-Item $mcpJson "$tempDeploy\mcp.json"
    }

    # AGENTS.md system prompt (loaded at runtime by copilotkit route)
    $agentsMd = Join-Path $RepoRoot "src\AGENTS.md"
    if (Test-Path $agentsMd) {
        Copy-Item $agentsMd "$tempDeploy\AGENTS.md"
    }

    Push-Location $tempDeploy
    tar -cf $backendZip --format=zip .
    Pop-Location
    Remove-Item $tempDeploy -Recurse -Force
    $zipSize = [math]::Round((Get-Item $backendZip).Length / 1MB, 1)
    Write-Ok "Backend ZIP : $backendZip ($zipSize MB)"

    # 6.6 — Déployer (full — --clean true)
    Write-Step "Déploiement sur App Service (full — avec --clean)..."
    az webapp deploy `
        --name $BackendAppName `
        --resource-group $ResourceGroup `
        --src-path $backendZip `
        --type zip `
        --clean true `
        -o none
    Remove-Item $backendZip -ErrorAction SilentlyContinue
    Write-Ok "Backend déployé → https://$BackendAppName.azurewebsites.net"
}

} # end Phase 6

# ═══════════════════════════════════════════════════════════════
# PHASE 7 — DÉPLOIEMENT FRONTEND (full deploy ou -Only frontend)
# ═══════════════════════════════════════════════════════════════
if ($FullDeploy -or $Only -eq "frontend") {
Write-Phase "7" "Déploiement Frontend (Static Web App)"

# 7.1 — Deployment token
Write-Step "Récupération du deployment token SWA..."
$SWA_TOKEN = az staticwebapp secrets list `
    --name $SwaName `
    --resource-group $ResourceGroup `
    --query "properties.apiKey" -o tsv
Write-Ok "Token récupéré"

# 7.2 — Déployer via SWA CLI
$frontendDist = Join-Path $RepoRoot "src\Workload\Frontend\dist"
Write-Step "Déploiement via SWA CLI..."
npx @azure/static-web-apps-cli deploy $frontendDist `
    --deployment-token $SWA_TOKEN `
    --env production 2>$null

if ($LASTEXITCODE -ne 0) {
    Write-Warn "SWA CLI a échoué — création du ZIP pour upload manuel..."
    $feZip = Join-Path $RepoRoot "frontend-deploy.zip"
    Compress-Archive -Path "$frontendDist\*" -DestinationPath $feZip -Force
    Write-Warn "ZIP : $feZip"
    Write-Warn "Upload manuellement via Azure Cloud Shell :"
    Write-Warn "  npx @azure/static-web-apps-cli deploy ./dist --deployment-token <TOKEN> --env production"
} else {
    Write-Ok "Frontend déployé → https://$CustomDomain"
}

} # end Phase 7

# ═══════════════════════════════════════════════════════════════
# PHASE 8 — BUILD NUGET PACKAGE (full deploy ou -Only nuget)
# ═══════════════════════════════════════════════════════════════
if ($FullDeploy -or $Only -eq "nuget") {
Write-Phase "8" "Build NuGet Package"

$nugetOutputDir = Join-Path $RepoRoot "build\output"
if (-not (Test-Path $nugetOutputDir)) {
    New-Item $nugetOutputDir -ItemType Directory -Force | Out-Null
}

# 8.1 — Générer le .nuspec
$nuspecPath = Join-Path $nugetOutputDir "Org.SkyNavAgent.nuspec"
@"
<?xml version="1.0" encoding="utf-8"?>
<package>
  <metadata>
    <id>Org.SkyNavAgent</id>
    <version>$NuGetVersion</version>
    <authors>fredgis</authors>
    <description>SkyNav Fleet Manager — Fabric Workload for hot air balloon fleet management</description>
  </metadata>
  <files>
    <file src="BE\**\*" target="BE" />
    <file src="FE\**\*" target="FE" />
  </files>
</package>
"@ | Set-Content $nuspecPath -NoNewline

# 8.2 — BE folder (WorkloadManifest.xml + item .xml files)
$beDir = Join-Path $nugetOutputDir "BE"
if (Test-Path $beDir) { Remove-Item $beDir -Recurse -Force }
New-Item $beDir -ItemType Directory -Force | Out-Null

$manifestSrc = Join-Path $RepoRoot "src\Workload\Manifest"
Copy-Item "$manifestSrc\WorkloadManifest.xml" "$beDir\WorkloadManifest.xml"

$itemsSrc = Join-Path $manifestSrc "items"
if (Test-Path $itemsSrc) {
    Get-ChildItem $itemsSrc -Recurse -Filter "*.xml" | ForEach-Object {
        Copy-Item $_.FullName "$beDir\$($_.Name)"
    }
}

# 8.3 — FE folder (Product.json + item .json files + assets)
$feDir = Join-Path $nugetOutputDir "FE"
if (Test-Path $feDir) { Remove-Item $feDir -Recurse -Force }
New-Item $feDir -ItemType Directory -Force | Out-Null

Copy-Item "$manifestSrc\Product.json" "$feDir\Product.json"

if (Test-Path $itemsSrc) {
    Get-ChildItem $itemsSrc -Recurse -Filter "*.json" | ForEach-Object {
        Copy-Item $_.FullName "$feDir\$($_.Name)"
    }
}

$assetsDest = Join-Path $feDir "assets"
New-Item $assetsDest -ItemType Directory -Force | Out-Null
$assetsSrc = Join-Path $manifestSrc "assets"
Assert-ManifestPackagingInputs -ManifestRoot $manifestSrc -ItemsRoot $itemsSrc
if (Test-Path $assetsSrc) {
    $supportedManifestAssets = @(
        Get-ChildItem $assetsSrc -File |
            Where-Object { $_.Extension.ToLowerInvariant() -in $AllowedManifestAssetExtensions }
    )

    foreach ($assetFile in $supportedManifestAssets) {
        Copy-Item $assetFile.FullName (Join-Path $assetsDest $assetFile.Name)
    }
} else {
    Write-Warn "Dossier assets/ absent — le NuGet n'aura pas d'icône"
}

# 8.4 — Créer le .nupkg
Write-Step "Génération du .nupkg..."
$nupkgPath = Join-Path $nugetOutputDir "Org.SkyNavAgent.$NuGetVersion.nupkg"
if (Test-Path $nupkgPath) { Remove-Item $nupkgPath }

$nuGetCmd = Get-Command "nuget" -ErrorAction SilentlyContinue
if ($nuGetCmd) {
    Push-Location $nugetOutputDir
    nuget pack $nuspecPath -OutputDirectory $nugetOutputDir
    Pop-Location
} else {
    Write-Warn "NuGet CLI non trouvé — création manuelle (.nupkg = ZIP renommé)..."
    Push-Location $nugetOutputDir
    tar -cf "$nupkgPath.zip" --format=zip BE FE
    Pop-Location
    Move-Item "$nupkgPath.zip" $nupkgPath -Force
}

$nupkgFile = Get-ChildItem $nugetOutputDir -Filter "*.nupkg" | Select-Object -First 1
if ($nupkgFile) {
    Write-Ok "NuGet package : $($nupkgFile.FullName)"
} else {
    Write-Err "Aucun .nupkg généré"
}

} # end Phase 8

# ═══════════════════════════════════════════════════════════════
# RÉSUMÉ FINAL
# ═══════════════════════════════════════════════════════════════
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
if ($FullDeploy) {
    Write-Host "  DÉPLOIEMENT COMPLET TERMINÉ ✔" -ForegroundColor Green
} else {
    Write-Host "  REDÉPLOIEMENT [$($Only.ToUpper())] TERMINÉ ✔" -ForegroundColor Green
}
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

if ($FullDeploy) {
Write-Host "  Ressources créées :" -ForegroundColor White
Write-Host "    • Resource Group    : $ResourceGroup" -ForegroundColor Gray
Write-Host "    • App Service       : https://$BackendAppName.azurewebsites.net" -ForegroundColor Gray
Write-Host "    • Static Web App    : https://$CustomDomain" -ForegroundColor Gray
Write-Host "    • Entra ID App      : $AAD_CLIENT_ID" -ForegroundColor Gray
Write-Host "    • Managed Identity  : $MI_PRINCIPAL_ID" -ForegroundColor Gray
Write-Host ""
if ($nupkgFile) {
    Write-Host "  NuGet Package : $($nupkgFile.FullName)" -ForegroundColor White
}
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Yellow
Write-Host "  ÉTAPES MANUELLES RESTANTES" -ForegroundColor Yellow
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Yellow
Write-Host ""
Write-Host "  1. GRANT KQL VIEWER ROLE" -ForegroundColor White
Write-Host "     Exécutez dans votre Eventhouse (KQL Query Editor) :" -ForegroundColor Gray
Write-Host "     .add database $EventhouseDatabase viewers ('aadapp=$MI_PRINCIPAL_ID;$TENANT_ID')" -ForegroundColor Cyan
Write-Host ""
Write-Host "  2. GRANT FABRIC WORKSPACE ROLE (Ontology / IQ API)" -ForegroundColor White
Write-Host "     La Managed Identity du backend doit être Member ou Contributor du workspace Fabric" -ForegroundColor Gray
Write-Host "     pour accéder à l'API Ontology (IQ) via DefaultAzureCredential." -ForegroundColor Gray
Write-Host "     → Fabric Portal → Workspace Settings → Manage access" -ForegroundColor Gray
Write-Host "     → Add people → coller le Principal ID : $MI_PRINCIPAL_ID" -ForegroundColor Cyan
Write-Host "     → Rôle : Member (ou Contributor)" -ForegroundColor Cyan
Write-Host ""
Write-Host "  3. UPLOAD NUGET" -ForegroundColor White
Write-Host "     → admin.fabric.microsoft.com → Workload Publishing → Upload" -ForegroundColor Gray
if ($nupkgFile) {
    Write-Host "     → Fichier : $($nupkgFile.FullName)" -ForegroundColor Cyan
}
Write-Host ""
Write-Host "  4. ACTIVER LE WORKLOAD" -ForegroundColor White
Write-Host "     → Fabric Admin Portal → Tenant Settings → Additional workloads" -ForegroundColor Gray
Write-Host "     → Capacity Settings → Activer 'Org.SkyNavAgent'" -ForegroundColor Gray
Write-Host ""
Write-Host "  5. (OPTIONNEL) CONFIGURER FABRIC ACTIVATOR" -ForegroundColor White
Write-Host "     → Webhook URL  : https://$BackendAppName.azurewebsites.net/api/webhook/activator" -ForegroundColor Cyan
Write-Host "     → Header secret: $WEBHOOK_SECRET" -ForegroundColor Cyan
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Yellow
Write-Host "  ⚠  SAUVEGARDEZ ces valeurs — elles ne seront plus affichées :" -ForegroundColor Yellow
Write-Host "     Webhook Secret : $WEBHOOK_SECRET" -ForegroundColor Cyan
Write-Host "     MI Principal   : $MI_PRINCIPAL_ID" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan

} else {
    # Résumé mode ciblé
    switch ($Only) {
        "frontend" {
            Write-Host "  Frontend rebuildé et redéployé sur :" -ForegroundColor White
            Write-Host "    → https://$CustomDomain" -ForegroundColor Cyan
        }
        "backend" {
            Write-Host "  Backend + MCP Servers rebuildés et redéployés sur :" -ForegroundColor White
            Write-Host "    → https://$BackendAppName.azurewebsites.net" -ForegroundColor Cyan
            Write-Host ""
            Write-Host "  Vérifier : curl https://$BackendAppName.azurewebsites.net/health" -ForegroundColor Gray
        }
        "nuget" {
            Write-Host "  Frontend rebuildé + NuGet regénéré :" -ForegroundColor White
            $pkg = Get-ChildItem (Join-Path $RepoRoot "build\output") -Filter "*.nupkg" -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($pkg) {
                Write-Host "    → $($pkg.FullName)" -ForegroundColor Cyan
            }
            Write-Host ""
            Write-Host "  → Uploadez dans admin.fabric.microsoft.com → Workload Publishing" -ForegroundColor Yellow
        }
    }
}

Write-Host ""
Write-Host "  6. VÉRIFIER" -ForegroundColor White
Write-Host "     → curl https://$BackendAppName.azurewebsites.net/health" -ForegroundColor Cyan
Write-Host "     → Fabric → + New → SkyNav Dashboard" -ForegroundColor Gray
Write-Host ""
