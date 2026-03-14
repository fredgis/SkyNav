# 🚀 SkyNav Agent — Déploiement Automatisé via PowerShell

> **Audience** : Administrateur Azure + Entra ID + Microsoft Fabric  
> **Durée estimée** : ~30 min (script) + ~15 min (étapes manuelles)  
> **Branche** : `006-SkyNav-Agent`

---

## Table des matières

1. [Pré-requis](#-pré-requis)
2. [Paramètres à renseigner](#-paramètres-à-renseigner)
3. [Script de déploiement complet](#-script-de-déploiement-complet)
4. [Étapes manuelles post-script](#-étapes-manuelles-post-script)
5. [Vérification du déploiement](#-vérification-du-déploiement)
6. [Rollback / Nettoyage](#-rollback--nettoyage)
7. [Référence des phases](#-référence-des-phases)

---

## 📋 Pré-requis

| Outil | Version min | Vérification |
|-------|-------------|--------------|
| PowerShell | 7+ | `$PSVersionTable.PSVersion` |
| Node.js | 18+ | `node --version` |
| npm | 9+ | `npm --version` |
| Azure CLI | 2.60+ | `az --version` |
| NuGet CLI | 6+ | `nuget help` (ou `dotnet nuget`) |
| Git | 2.40+ | `git --version` |

**Permissions requises** :
- ✅ Azure Subscription Owner ou Contributor + User Access Administrator
- ✅ Entra ID — Application Administrator (ou Global Admin)
- ✅ Fabric Capacity Administrator
- ✅ DNS — Accès pour ajouter un CNAME sur le domaine cible

---

## 🔧 Paramètres à renseigner

Avant d'exécuter le script, copiez et remplissez ce bloc de variables.
**Seuls ces paramètres doivent être modifiés** — tout le reste est automatisé.

```powershell
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# PARAMÈTRES À REMPLIR AVANT EXÉCUTION
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
$RESOURCE_GROUP       = "rg-skynav-agent"
$LOCATION             = "westeurope"
$APP_SERVICE_PLAN     = "plan-skynav-agent"
$BACKEND_APP_NAME     = "skynav-agent-backend"     # → {name}.azurewebsites.net
$SWA_NAME             = "skynav-agent-frontend"
$CUSTOM_DOMAIN        = "skynav.fredgis.com"        # Domaine custom vérifié dans Entra ID
$ENTRA_APP_NAME       = "SkyNav Fleet Manager"

# Fabric resources (PROVIDED — déjà existants dans le workspace)
$EVENTHOUSE_CLUSTER_URL = "https://YOUR-CLUSTER.westeurope.kusto.data.microsoft.com"
$EVENTHOUSE_DATABASE    = "skynav_telemetry"
$ONTOLOGY_API_URL       = "https://api.fabric.microsoft.com/v1/workspaces/YOUR-WORKSPACE-ID/iq"
$ONTOLOGY_NAME          = "SkyNav_Fleet_Ontology"

# Chemin vers le repo cloné
$REPO_ROOT            = "C:\Users\fredg\repo-skynav\SkyNav"

# Version du package NuGet
$NUGET_VERSION        = "1.0.0"
```

> ⚠️ **Ne pas committer ce fichier avec des valeurs réelles** — les secrets sont générés automatiquement par le script.

---

## 🖥️ Script de déploiement complet

Le script ci-dessous exécute les phases dans l'ordre des dépendances du
[Deployment Dependency Graph](./README.md#deployment-dependency-graph).

Copiez-le dans un fichier `deploy-skynav.ps1` et exécutez-le depuis PowerShell 7+.

```powershell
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
      - Upload du NuGet dans Fabric Admin Portal
      - Activation du workload dans Fabric Capacity Settings
      - (Optionnel) Configuration Fabric Activator webhook
      - Ajout KQL Viewer role pour la Managed Identity

.NOTES
    Auteur  : fredgis + Copilot
    Branche : 006-SkyNav-Agent
    Licence : MIT
#>

# ═══════════════════════════════════════════════════════════════
# PARAMÈTRES — MODIFIER ICI AVANT EXÉCUTION
# ═══════════════════════════════════════════════════════════════
param(
    [string]$ResourceGroup       = "rg-skynav-agent",
    [string]$Location            = "westeurope",
    [string]$AppServicePlan      = "plan-skynav-agent",
    [string]$BackendAppName      = "skynav-agent-backend",
    [string]$SwaName             = "skynav-agent-frontend",
    [string]$CustomDomain        = "skynav.fredgis.com",
    [string]$EntraAppName        = "SkyNav Fleet Manager",
    [string]$EventhouseClusterUrl = "",
    [string]$EventhouseDatabase  = "skynav_telemetry",
    [string]$OntologyApiUrl      = "",
    [string]$OntologyName        = "SkyNav_Fleet_Ontology",
    [string]$RepoRoot            = "C:\Users\fredg\repo-skynav\SkyNav",
    [string]$NuGetVersion        = "1.0.0"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Helpers ────────────────────────────────────────────────────
function Write-Phase  { param([string]$n, [string]$t) Write-Host "`n$([char]0x2550)$([char]0x2550) Phase $n : $t $('═' * (50 - $t.Length))" -ForegroundColor Cyan }
function Write-Step   { param([string]$t) Write-Host "  → $t" -ForegroundColor Green }
function Write-Warn   { param([string]$t) Write-Host "  ⚠ $t" -ForegroundColor Yellow }
function Write-Err    { param([string]$t) Write-Host "  ✖ $t" -ForegroundColor Red }
function Write-Ok     { param([string]$t) Write-Host "  ✔ $t" -ForegroundColor Green }

function Assert-Command {
    param([string]$cmd, [string]$label)
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Err "$label introuvable ($cmd). Installez-le avant de continuer."
        exit 1
    }
}

# ═══════════════════════════════════════════════════════════════
# PHASE 0 — VALIDATION DES PRÉ-REQUIS
# ═══════════════════════════════════════════════════════════════
Write-Phase "0" "Validation des pré-requis"

# Vérifier les outils
Assert-Command "node" "Node.js"
Assert-Command "npm"  "npm"
Assert-Command "az"   "Azure CLI"
Assert-Command "git"  "Git"

# Vérifier Node.js >= 18
$nodeVersion = (node --version).Replace("v","")
if ([version]$nodeVersion -lt [version]"18.0.0") {
    Write-Err "Node.js 18+ requis (actuel: $nodeVersion)"
    exit 1
}
Write-Ok "Node.js $nodeVersion"

# Vérifier PowerShell >= 7
if ($PSVersionTable.PSVersion.Major -lt 7) {
    Write-Err "PowerShell 7+ requis (actuel: $($PSVersionTable.PSVersion))"
    exit 1
}
Write-Ok "PowerShell $($PSVersionTable.PSVersion)"

# Vérifier que le repo existe
if (-not (Test-Path "$RepoRoot\src\Workload")) {
    Write-Err "Repo introuvable à $RepoRoot — vérifiez le paramètre RepoRoot"
    exit 1
}
Write-Ok "Repo trouvé : $RepoRoot"

# Vérifier les paramètres obligatoires Fabric
if ([string]::IsNullOrWhiteSpace($EventhouseClusterUrl)) {
    Write-Err "EventhouseClusterUrl est requis (URL du cluster KQL Eventhouse)"
    exit 1
}
if ([string]::IsNullOrWhiteSpace($OntologyApiUrl)) {
    Write-Err "OntologyApiUrl est requis (URL de l'API Fabric IQ)"
    exit 1
}
Write-Ok "Paramètres Fabric validés"

# ═══════════════════════════════════════════════════════════════
# PHASE 1 — LOGIN AZURE ET CONTEXTE
# ═══════════════════════════════════════════════════════════════
Write-Phase "1" "Login Azure"

# Vérifier si déjà connecté
$account = az account show 2>$null | ConvertFrom-Json
if (-not $account) {
    Write-Step "Connexion Azure requise — ouverture du navigateur..."
    az login
    $account = az account show | ConvertFrom-Json
}
$TENANT_ID = $account.tenantId
$SUBSCRIPTION_ID = $account.id
Write-Ok "Connecté : $($account.user.name)"
Write-Ok "Tenant   : $TENANT_ID"
Write-Ok "Sub      : $SUBSCRIPTION_ID ($($account.name))"

# ═══════════════════════════════════════════════════════════════
# PHASE 2 — ENREGISTREMENT ENTRA ID (APP REGISTRATION)
# ═══════════════════════════════════════════════════════════════
Write-Phase "2" "Entra ID App Registration"

# Vérifier si l'app existe déjà
Write-Step "Recherche de l'app '$EntraAppName'..."
$existingApp = az ad app list --display-name $EntraAppName --query "[0]" 2>$null | ConvertFrom-Json
if ($existingApp) {
    $AAD_CLIENT_ID = $existingApp.appId
    Write-Ok "App existante trouvée : $AAD_CLIENT_ID"
} else {
    Write-Step "Création de l'app Entra ID (multitenant, SPA)..."

    # Créer l'app registration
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

# Configurer les Redirect URIs SPA (idempotent)
Write-Step "Configuration des Redirect URIs SPA..."
$redirectUris = @(
    "http://localhost:60006/close",
    "https://app.powerbi.com/workloadSignIn/$TENANT_ID/Org.SkyNavAgent",
    "https://app.fabric.microsoft.com/workloadSignIn/$TENANT_ID/Org.SkyNavAgent",
    "https://$CustomDomain/close"
)
$spaConfig = @{ redirectUris = $redirectUris } | ConvertTo-Json -Compress
az ad app update --id $AAD_CLIENT_ID --set "spa=$spaConfig" 2>$null
# Activer les flux client publics
az ad app update --id $AAD_CLIENT_ID --set "isFallbackPublicClient=true" 2>$null
Write-Ok "Redirect URIs configurées ($($redirectUris.Count) URIs)"

# Ajouter les permissions Power BI Service (delegated)
Write-Step "Ajout des permissions Power BI Service..."
$PBI_API = "00000009-0000-0000-c000-000000000000"
$pbiSp = az ad sp list --filter "displayName eq 'Power BI Service'" --query "[0].oauth2PermissionScopes" 2>$null | ConvertFrom-Json

if ($pbiSp) {
    $wsRead  = ($pbiSp | Where-Object { $_.value -eq 'Workspace.Read.All' }).id
    $itemRead = ($pbiSp | Where-Object { $_.value -eq 'Item.Read.All' }).id
    $itemRW  = ($pbiSp | Where-Object { $_.value -eq 'Item.ReadWrite.All' }).id

    $perms = @()
    if ($wsRead)   { $perms += "$wsRead=Scope" }
    if ($itemRead) { $perms += "$itemRead=Scope" }
    if ($itemRW)   { $perms += "$itemRW=Scope" }

    if ($perms.Count -gt 0) {
        az ad app permission add --id $AAD_CLIENT_ID --api $PBI_API --api-permissions @perms 2>$null
        Write-Ok "Permissions PBI ajoutées : Workspace.Read.All, Item.Read.All, Item.ReadWrite.All"
    }

    # Admin consent
    Write-Step "Grant admin consent..."
    az ad app permission admin-consent --id $AAD_CLIENT_ID 2>$null
    Write-Ok "Admin consent accordé"
} else {
    Write-Warn "Service Principal 'Power BI Service' introuvable — permissions à ajouter manuellement"
}

# Créer le Service Principal si nécessaire
$sp = az ad sp list --filter "appId eq '$AAD_CLIENT_ID'" --query "[0].id" -o tsv 2>$null
if ([string]::IsNullOrWhiteSpace($sp)) {
    Write-Step "Création du Service Principal..."
    az ad sp create --id $AAD_CLIENT_ID 2>$null | Out-Null
    Write-Ok "Service Principal créé"
}

Write-Host ""
Write-Host "  ┌─────────────────────────────────────────────────┐" -ForegroundColor Magenta
Write-Host "  │  AAD_CLIENT_ID = $AAD_CLIENT_ID  │" -ForegroundColor Magenta
Write-Host "  │  TENANT_ID     = $TENANT_ID  │" -ForegroundColor Magenta
Write-Host "  └─────────────────────────────────────────────────┘" -ForegroundColor Magenta

# ═══════════════════════════════════════════════════════════════
# PHASE 3 — INFRASTRUCTURE AZURE
# ═══════════════════════════════════════════════════════════════
Write-Phase "3" "Infrastructure Azure"

# 3.1 — Resource Group
Write-Step "Création Resource Group '$ResourceGroup' ($Location)..."
az group create --name $ResourceGroup --location $Location -o none
Write-Ok "Resource Group créé"

# 3.2 — App Service Plan (Linux, B1)
Write-Step "Création App Service Plan '$AppServicePlan' (B1, Linux)..."
az appservice plan create `
    --name $AppServicePlan `
    --resource-group $ResourceGroup `
    --sku B1 `
    --is-linux `
    -o none
Write-Ok "App Service Plan créé"

# 3.3 — App Service (Backend)
Write-Step "Création App Service '$BackendAppName' (Node 18 LTS)..."
az webapp create `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --plan $AppServicePlan `
    --runtime "NODE:18-lts" `
    -o none
Write-Ok "App Service créé → https://$BackendAppName.azurewebsites.net"

# 3.4 — Managed Identity
Write-Step "Activation Managed Identity (system-assigned)..."
$identity = az webapp identity assign `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    2>$null | ConvertFrom-Json
$MI_PRINCIPAL_ID = $identity.principalId
Write-Ok "Managed Identity activée — Principal ID : $MI_PRINCIPAL_ID"

# 3.5 — Static Web App
Write-Step "Création Static Web App '$SwaName' (Standard)..."
az staticwebapp create `
    --name $SwaName `
    --resource-group $ResourceGroup `
    --location $Location `
    --sku Standard `
    -o none 2>$null
Write-Ok "Static Web App créée"

# 3.6 — Récupérer le hostname par défaut du SWA (pour le CNAME)
$swaHostname = az staticwebapp show `
    --name $SwaName `
    --resource-group $ResourceGroup `
    --query "defaultHostname" -o tsv
Write-Ok "SWA hostname : $swaHostname"

# ═══════════════════════════════════════════════════════════════
# PHASE 4 — CUSTOM DOMAIN
# ═══════════════════════════════════════════════════════════════
Write-Phase "4" "Custom Domain"

Write-Host ""
Write-Host "  ┌──────────────────────────────────────────────────────────┐" -ForegroundColor Yellow
Write-Host "  │  ACTION DNS REQUISE                                      │" -ForegroundColor Yellow
Write-Host "  │                                                          │" -ForegroundColor Yellow
Write-Host "  │  Ajoutez un enregistrement CNAME dans votre DNS :       │" -ForegroundColor Yellow
Write-Host "  │                                                          │" -ForegroundColor Yellow
Write-Host "  │    $CustomDomain  CNAME  $swaHostname" -ForegroundColor White
Write-Host "  │                                                          │" -ForegroundColor Yellow
Write-Host "  │  Si ce CNAME est DÉJÀ en place, continuez.              │" -ForegroundColor Yellow
Write-Host "  └──────────────────────────────────────────────────────────┘" -ForegroundColor Yellow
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
    Write-Warn "Custom domain ignoré — à configurer manuellement après mise en place du CNAME"
    Write-Warn "Commande : az staticwebapp hostname set --name $SwaName --resource-group $ResourceGroup --hostname $CustomDomain"
}

# ═══════════════════════════════════════════════════════════════
# PHASE 5 — BUILD (Frontend, Backend, MCP Servers)
# ═══════════════════════════════════════════════════════════════
Write-Phase "5" "Build"

Push-Location $RepoRoot

# 5.1 — MCP Servers (doit être buildé avant le Backend car le Backend les spawn)
Write-Step "Build MCP Servers..."
Push-Location "src\mcp-servers"
npm install --loglevel error 2>&1 | Out-Null
npm run build
if ($LASTEXITCODE -ne 0) { Write-Err "Build MCP Servers échoué"; exit 1 }
Write-Ok "MCP Servers buildés"
Pop-Location

# 5.2 — Backend
Write-Step "Build Backend..."
Push-Location "src\Workload\Backend"
npm install --loglevel error 2>&1 | Out-Null
npm run build
if ($LASTEXITCODE -ne 0) { Write-Err "Build Backend échoué"; exit 1 }
Write-Ok "Backend buildé"
Pop-Location

# 5.3 — Frontend (nécessite VITE_API_URL)
Write-Step "Build Frontend (VITE_API_URL → https://$BackendAppName.azurewebsites.net/api)..."
Push-Location "src\Workload\Frontend"
$env:VITE_API_URL = "https://$BackendAppName.azurewebsites.net/api"
"VITE_API_URL=https://$BackendAppName.azurewebsites.net/api" | Set-Content ".env.production" -Force
npm install --loglevel error 2>&1 | Out-Null
npm run build
if ($LASTEXITCODE -ne 0) { Write-Err "Build Frontend échoué"; exit 1 }
Write-Ok "Frontend buildé"
Pop-Location

Pop-Location

# ═══════════════════════════════════════════════════════════════
# PHASE 6 — CONFIGURATION ET DÉPLOIEMENT BACKEND
# ═══════════════════════════════════════════════════════════════
Write-Phase "6" "Déploiement Backend"

# 6.1 — Générer le webhook secret (HMAC)
$WEBHOOK_SECRET = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })
Write-Step "Webhook HMAC secret généré (64 hex chars)"

# 6.2 — Configurer les env vars sur App Service
Write-Step "Configuration des variables d'environnement..."
az webapp config appsettings set `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --settings `
        NODE_ENV=production `
        PORT=8080 `
        SKYNAV_EVENTHOUSE_CLUSTER_URL="$EventhouseClusterUrl" `
        SKYNAV_EVENTHOUSE_DATABASE="$EventhouseDatabase" `
        SKYNAV_ONTOLOGY_API_URL="$OntologyApiUrl" `
        SKYNAV_ONTOLOGY_NAME="$OntologyName" `
        SKYNAV_AAD_CLIENT_ID="$AAD_CLIENT_ID" `
        SKYNAV_AAD_TENANT_ID="$TENANT_ID" `
        SKYNAV_WEBHOOK_SECRET="$WEBHOOK_SECRET" `
        SKYNAV_DOMAIN="$CustomDomain" `
    -o none
Write-Ok "10 variables d'environnement configurées"

# 6.3 — Configurer la commande de démarrage
Write-Step "Configuration startup command..."
az webapp config set `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --startup-file "node dist/index.js" `
    -o none
Write-Ok "Startup command : node dist/index.js"

# 6.4 — Mettre à jour le WorkloadManifest.xml avec le vrai AppId
Write-Step "Mise à jour du WorkloadManifest.xml avec l'AppId..."
$manifestPath = Join-Path $RepoRoot "src\Workload\Manifest\WorkloadManifest.xml"
$manifestContent = Get-Content $manifestPath -Raw
$manifestContent = $manifestContent -replace '\{\{SKYNAV_AAD_APP_ID\}\}', $AAD_CLIENT_ID
$manifestContent = $manifestContent -replace 'skynav-backend\.azurewebsites\.net', "$BackendAppName.azurewebsites.net"
Set-Content $manifestPath $manifestContent -NoNewline
Write-Ok "Manifest mis à jour (AppId: $AAD_CLIENT_ID)"

# 6.5 — Créer le ZIP de déploiement Backend
Write-Step "Création du package de déploiement Backend..."
Push-Location (Join-Path $RepoRoot "src\Workload\Backend")

$backendZip = Join-Path $RepoRoot "backend-deploy.zip"
if (Test-Path $backendZip) { Remove-Item $backendZip }

# Inclure dist/, package.json, package-lock.json, et les MCP servers (spawned via stdio)
$tempDeploy = Join-Path $RepoRoot "_deploy_staging"
if (Test-Path $tempDeploy) { Remove-Item $tempDeploy -Recurse -Force }
New-Item $tempDeploy -ItemType Directory -Force | Out-Null

# Backend
Copy-Item -Path "dist" -Destination "$tempDeploy\dist" -Recurse
Copy-Item -Path "package.json" -Destination "$tempDeploy\package.json"
Copy-Item -Path "package-lock.json" -Destination "$tempDeploy\package-lock.json" -ErrorAction SilentlyContinue

# MCP Servers (le backend les spawn via stdio — ils doivent être dans le package)
$mcpSrc = Join-Path $RepoRoot "src\mcp-servers"
$mcpDest = Join-Path $tempDeploy "mcp-servers"
New-Item $mcpDest -ItemType Directory -Force | Out-Null
Copy-Item -Path "$mcpSrc\dist" -Destination "$mcpDest\dist" -Recurse
Copy-Item -Path "$mcpSrc\package.json" -Destination "$mcpDest\package.json"
Copy-Item -Path "$mcpSrc\package-lock.json" -Destination "$mcpDest\package-lock.json" -ErrorAction SilentlyContinue

# Shared types
$sharedSrc = Join-Path $RepoRoot "src\shared"
if (Test-Path $sharedSrc) {
    Copy-Item -Path $sharedSrc -Destination "$tempDeploy\shared" -Recurse
}

# mcp.json config
$mcpJsonSrc = Join-Path $RepoRoot "src\mcp.json"
if (Test-Path $mcpJsonSrc) {
    Copy-Item -Path $mcpJsonSrc -Destination "$tempDeploy\mcp.json"
}

Compress-Archive -Path "$tempDeploy\*" -DestinationPath $backendZip -Force
Remove-Item $tempDeploy -Recurse -Force
Pop-Location
Write-Ok "Backend ZIP créé : $backendZip"

# 6.6 — Déployer le Backend sur App Service
Write-Step "Déploiement Backend sur App Service..."
az webapp deploy `
    --name $BackendAppName `
    --resource-group $ResourceGroup `
    --src-path $backendZip `
    --type zip `
    -o none
Remove-Item $backendZip -ErrorAction SilentlyContinue
Write-Ok "Backend déployé sur https://$BackendAppName.azurewebsites.net"

# ═══════════════════════════════════════════════════════════════
# PHASE 7 — DÉPLOIEMENT FRONTEND (Static Web App)
# ═══════════════════════════════════════════════════════════════
Write-Phase "7" "Déploiement Frontend"

# 7.1 — Récupérer le deployment token de la SWA
Write-Step "Récupération du deployment token SWA..."
$SWA_TOKEN = az staticwebapp secrets list `
    --name $SwaName `
    --resource-group $ResourceGroup `
    --query "properties.apiKey" -o tsv
Write-Ok "Token récupéré"

# 7.2 — Déployer via SWA CLI
$frontendDist = Join-Path $RepoRoot "src\Workload\Frontend\dist"
Write-Step "Déploiement du Frontend via SWA CLI..."
npx @azure/static-web-apps-cli deploy $frontendDist `
    --deployment-token $SWA_TOKEN `
    --env production
if ($LASTEXITCODE -ne 0) {
    Write-Warn "SWA CLI a échoué — tentative via upload ZIP..."
    $feZip = Join-Path $RepoRoot "frontend-deploy.zip"
    Compress-Archive -Path "$frontendDist\*" -DestinationPath $feZip -Force
    Write-Warn "ZIP créé : $feZip — uploadez-le manuellement via Azure Cloud Shell"
    Write-Warn "  Commande : npx @azure/static-web-apps-cli deploy ./dist --deployment-token <TOKEN> --env production"
} else {
    Write-Ok "Frontend déployé sur https://$CustomDomain"
}

# ═══════════════════════════════════════════════════════════════
# PHASE 8 — BUILD NUGET PACKAGE
# ═══════════════════════════════════════════════════════════════
Write-Phase "8" "Build NuGet Package"

$nugetOutputDir = Join-Path $RepoRoot "build\output"
if (-not (Test-Path $nugetOutputDir)) {
    New-Item $nugetOutputDir -ItemType Directory -Force | Out-Null
}

# 8.1 — Créer le .nuspec dynamiquement
$nuspecPath = Join-Path $nugetOutputDir "Org.SkyNavAgent.nuspec"
$nuspecContent = @"
<?xml version="1.0" encoding="utf-8"?>
<package>
  <metadata>
    <id>Org.SkyNavAgent</id>
    <version>$NuGetVersion</version>
    <authors>fredgis</authors>
    <description>SkyNav Fleet Manager — Fabric Workload for hot air balloon fleet management</description>
  </metadata>
  <files>
    <file src="ManifestPackage\**\*" target="ManifestPackage" />
  </files>
</package>
"@
Set-Content $nuspecPath $nuspecContent -NoNewline

# 8.2 — Préparer le contenu du ManifestPackage
$manifestPkg = Join-Path $nugetOutputDir "ManifestPackage"
if (Test-Path $manifestPkg) { Remove-Item $manifestPkg -Recurse -Force }
New-Item $manifestPkg -ItemType Directory -Force | Out-Null

# Copier le manifest, Product.json, items
$manifestSrc = Join-Path $RepoRoot "src\Workload\Manifest"
Copy-Item "$manifestSrc\WorkloadManifest.xml" "$manifestPkg\WorkloadManifest.xml"
Copy-Item "$manifestSrc\Product.json" "$manifestPkg\Product.json"

# Items
$itemsSrc = Join-Path $manifestSrc "items"
if (Test-Path $itemsSrc) {
    Copy-Item $itemsSrc "$manifestPkg\items" -Recurse
}

# Assets (créer un icon placeholder si absent)
$assetsDest = Join-Path $manifestPkg "assets"
New-Item $assetsDest -ItemType Directory -Force | Out-Null
$assetsSrc = Join-Path $manifestSrc "assets"
if (Test-Path $assetsSrc) {
    Copy-Item "$assetsSrc\*" $assetsDest -Recurse
} else {
    Write-Warn "Dossier assets/ absent — le NuGet n'aura pas d'icône"
    Write-Warn "Ajoutez un icon.png dans src/Workload/Manifest/assets/ avant l'upload"
}

# Frontend dist (embarqué dans le NuGet pour certains déploiements)
$feDist = Join-Path $RepoRoot "src\Workload\Frontend\dist"
if (Test-Path $feDist) {
    Copy-Item $feDist "$manifestPkg\FrontendDist" -Recurse
    Write-Ok "Frontend dist embarqué dans le NuGet"
}

# 8.3 — Créer le .nupkg
Write-Step "Génération du package NuGet..."
$nuGetCmd = Get-Command "nuget" -ErrorAction SilentlyContinue
if ($nuGetCmd) {
    Push-Location $nugetOutputDir
    nuget pack $nuspecPath -OutputDirectory $nugetOutputDir
    Pop-Location
} else {
    # Fallback : créer le nupkg manuellement (c'est un ZIP renommé)
    Write-Warn "NuGet CLI non trouvé — création manuelle du .nupkg (ZIP renommé)..."
    $nupkgPath = Join-Path $nugetOutputDir "Org.SkyNavAgent.$NuGetVersion.nupkg"
    if (Test-Path $nupkgPath) { Remove-Item $nupkgPath }
    Compress-Archive -Path "$manifestPkg\*" -DestinationPath "$nupkgPath.zip" -Force
    Move-Item "$nupkgPath.zip" $nupkgPath -Force
    Write-Ok "Package créé (ZIP) : $nupkgPath"
}

$nupkgFile = Get-ChildItem $nugetOutputDir -Filter "*.nupkg" | Select-Object -First 1
if ($nupkgFile) {
    Write-Ok "NuGet package : $($nupkgFile.FullName)"
} else {
    Write-Err "Aucun .nupkg généré — vérifiez les logs ci-dessus"
}

# ═══════════════════════════════════════════════════════════════
# RÉSUMÉ FINAL
# ═══════════════════════════════════════════════════════════════
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  DÉPLOIEMENT AUTOMATISÉ TERMINÉ" -ForegroundColor Green
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Ressources créées :" -ForegroundColor White
Write-Host "    • Resource Group    : $ResourceGroup" -ForegroundColor Gray
Write-Host "    • App Service       : https://$BackendAppName.azurewebsites.net" -ForegroundColor Gray
Write-Host "    • Static Web App    : https://$CustomDomain" -ForegroundColor Gray
Write-Host "    • Entra ID App      : $AAD_CLIENT_ID" -ForegroundColor Gray
Write-Host "    • Managed Identity  : $MI_PRINCIPAL_ID" -ForegroundColor Gray
Write-Host "    • Webhook Secret    : $WEBHOOK_SECRET" -ForegroundColor Gray
Write-Host ""
Write-Host "  NuGet Package :" -ForegroundColor White
if ($nupkgFile) {
    Write-Host "    • $($nupkgFile.FullName)" -ForegroundColor Gray
}
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Yellow
Write-Host "  ÉTAPES MANUELLES RESTANTES (voir ci-dessous)" -ForegroundColor Yellow
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Yellow
Write-Host ""
Write-Host "  1. GRANT KQL VIEWER ROLE à la Managed Identity" -ForegroundColor White
Write-Host "     Exécutez dans votre Eventhouse (Azure Data Explorer) :" -ForegroundColor Gray
Write-Host "     .add database $EventhouseDatabase viewers ('aadapp=$MI_PRINCIPAL_ID;$TENANT_ID')" -ForegroundColor Cyan
Write-Host ""
Write-Host "  2. UPLOAD NUGET dans Fabric Admin Portal" -ForegroundColor White
Write-Host "     → admin.fabric.microsoft.com → Workload Publishing → Upload" -ForegroundColor Gray
if ($nupkgFile) {
    Write-Host "     → Fichier : $($nupkgFile.FullName)" -ForegroundColor Cyan
}
Write-Host ""
Write-Host "  3. ACTIVER LE WORKLOAD dans Fabric" -ForegroundColor White
Write-Host "     → Fabric Admin Portal → Tenant Settings → Additional workloads → Activer" -ForegroundColor Gray
Write-Host "     → Capacity Settings → Activer 'Org.SkyNavAgent'" -ForegroundColor Gray
Write-Host ""
Write-Host "  4. (OPTIONNEL) CONFIGURER FABRIC ACTIVATOR" -ForegroundColor White
Write-Host "     → Créer un Activator sur la table flight_alerts" -ForegroundColor Gray
Write-Host "     → Webhook URL : https://$BackendAppName.azurewebsites.net/api/webhook/activator" -ForegroundColor Cyan
Write-Host "     → Header X-Webhook-Secret : $WEBHOOK_SECRET" -ForegroundColor Cyan
Write-Host ""
Write-Host "  5. VÉRIFIER le déploiement" -ForegroundColor White
Write-Host "     → GET https://$BackendAppName.azurewebsites.net/health" -ForegroundColor Cyan
Write-Host "     → Ouvrir Fabric → + New → SkyNav Dashboard" -ForegroundColor Gray
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  ⚠  SAUVEGARDEZ le Webhook Secret ci-dessus — il ne sera" -ForegroundColor Yellow
Write-Host "     plus affiché après fermeture de ce terminal." -ForegroundColor Yellow
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
```

---

## ✋ Étapes manuelles post-script

Le script automatise 95% du processus. Les étapes suivantes **ne peuvent pas être automatisées**
car elles nécessitent une action dans un portail web ou un outil spécifique :

### 1. 🔑 Grant KQL Viewer Role (Eventhouse)

> **Pourquoi manuel ?** L'API KQL `.add database viewers` n'est pas accessible via Azure CLI.
> Il faut l'exécuter dans l'éditeur KQL de l'Eventhouse.

```kql
-- Exécutez dans votre Eventhouse (Azure Data Explorer Query Editor)
-- Remplacez les valeurs par celles affichées en fin de script

.add database skynav_telemetry viewers ('aadapp=<MI_PRINCIPAL_ID>;<TENANT_ID>')
```

**Où exécuter** : Azure Portal → Eventhouse → Query Editor, ou Fabric → Eventhouse → KQL Queryset.

### 2. 📤 Upload NuGet Package (Fabric Admin Portal)

> **Pourquoi manuel ?** L'API Fabric Workload Publishing n'est pas exposée publiquement
> via CLI. Le upload se fait via le portail admin.

1. Aller sur **[admin.fabric.microsoft.com](https://admin.fabric.microsoft.com)**
2. **Workload Publishing** → **Upload**
3. Sélectionner le fichier `.nupkg` généré dans `build/output/`
4. Attendre la validation (quelques secondes)

### 3. ✅ Activer le Workload (Fabric Tenant & Capacity Settings)

> **Pourquoi manuel ?** Les API Fabric Admin pour l'activation des workloads custom
> ne sont pas encore disponibles via CLI.

1. **Fabric Admin Portal** → **Tenant Settings**
2. Activer **"Additional workloads"** (ou **"Capacity admins can add additional workloads"**)
3. Aller dans **Capacity Settings** de votre capacité
4. Activer **`Org.SkyNavAgent`**
5. Rafraîchir le portail Fabric — **SkyNav Fleet Manager** apparaît dans le menu Create

### 4. ⚡ Configurer Fabric Activator (Optionnel)

> **Pourquoi manuel ?** L'API Fabric Activator webhook n'est pas exposée via CLI.

1. Dans votre workspace Fabric, créer un **Activator** sur la table `flight_alerts`
2. Configurer l'action webhook :
   - **URL** : `https://<BACKEND_APP_NAME>.azurewebsites.net/api/webhook/activator`
   - **Header** : `X-Webhook-Secret` = valeur affichée en fin de script
3. Les alertes seront poussées en temps réel aux sessions connectées via SSE

### 5. 🌐 Vérification du domaine dans Entra ID

> **Pourquoi potentiellement manuel ?** Si le domaine custom n'est pas encore vérifié
> dans Entra ID, il faut ajouter un enregistrement TXT dans le DNS.

1. Aller sur **[entra.microsoft.com](https://entra.microsoft.com)** → Identity → Settings → Domain names
2. Cliquer **Add custom domain** → saisir le domaine
3. Ajouter l'enregistrement **TXT** dans votre DNS
4. Cliquer **Verify**

> ℹ️ Cette étape n'est nécessaire que si le domaine n'a jamais été vérifié dans ce tenant.

---

## 🧪 Vérification du déploiement

Après avoir complété les étapes manuelles, vérifiez le déploiement :

```powershell
# 1. Health check Backend
Invoke-RestMethod "https://skynav-agent-backend.azurewebsites.net/health"

# 2. Vérifier que le frontend répond
Invoke-WebRequest "https://skynav.fredgis.com" -UseBasicParsing | Select-Object StatusCode

# 3. Tester dans Fabric
#    → Ouvrir un workspace Fabric
#    → Cliquer + New → SkyNav Dashboard devrait apparaître sous SkyNav Fleet Manager
```

**Checklist de validation** :

| Test | Attendu | Commande / Action |
|------|---------|-------------------|
| Backend health | HTTP 200 + JSON `{ status: "healthy" }` | `GET /health` |
| Frontend accessible | HTTP 200 | `GET https://skynav.fredgis.com` |
| Workload visible | "SkyNav Dashboard" dans le menu Create | Fabric Portal → + New |
| Map affiche des ballons | Icônes SVG sur la carte | Ouvrir le dashboard |
| Agent répond | Réponse à "Show me fleet status" | Sidebar agent → chat |
| Weather layers | Toggle ON → overlay visible | Contrôles carte |
| Ontology tab | Graphe d3-force avec entités | Onglet Ontology |

---

## 🔄 Rollback / Nettoyage

Pour supprimer toutes les ressources créées par le script :

```powershell
# ⚠️ ATTENTION : Supprime TOUT le resource group et son contenu

# 1. Supprimer les ressources Azure
az group delete --name rg-skynav-agent --yes --no-wait

# 2. Supprimer l'app registration Entra ID
$APP_ID = "votre-client-id"
az ad app delete --id $APP_ID

# 3. Supprimer le workload dans Fabric Admin Portal
#    → admin.fabric.microsoft.com → Workload Publishing → Supprimer Org.SkyNavAgent
```

---

## 📖 Référence des phases

| Phase | Nom | Automatisé | Dépend de |
|-------|-----|------------|-----------|
| 0 | Validation pré-requis | ✅ Script | — |
| 1 | Login Azure | ✅ Script | Phase 0 |
| 2 | Entra ID App Registration | ✅ Script | Phase 1 |
| 3 | Infrastructure Azure (RG, App Service, SWA, MI) | ✅ Script | Phase 1 |
| 4 | Custom Domain (CNAME) | ⚡ Semi-auto | Phase 3 + DNS |
| 5 | Build (Frontend, Backend, MCP) | ✅ Script | Phase 2, 3 |
| 6 | Config + Deploy Backend | ✅ Script | Phase 2, 3, 5 |
| 7 | Deploy Frontend (SWA) | ✅ Script | Phase 4, 5 |
| 8 | Build NuGet Package | ✅ Script | Phase 5, 6 |
| 9 | Grant KQL Viewer Role | ✋ Manuel | Phase 3 (MI) |
| 10 | Upload NuGet | ✋ Manuel | Phase 8 |
| 11 | Activer Workload Fabric | ✋ Manuel | Phase 10 |
| 12 | Configurer Activator | ✋ Manuel (optionnel) | Phase 6, 11 |

> Voir le [Deployment Dependency Graph](./README.md#deployment-dependency-graph) pour la vue visuelle complète.
