# Azure Deployment Script for SkyNav Agent Workload
# Deploys Frontend to Azure Static Web Apps and Backend to Azure App Service

param(
    [string]$ResourceGroup = "rg-skynav-agent",
    [string]$Location = "eastus",
    [string]$StaticWebAppName = "skynav-agent-frontend",
    [string]$AppServiceName = "skynav-agent-backend",
    [string]$AppServicePlan = "plan-skynav-agent",
    [string]$CustomDomain = "skynav.fredgis.com"
)

$ErrorActionPreference = "Stop"

Write-Host "Deploying SkyNav Agent to Azure" -ForegroundColor Cyan
Write-Host "Resource Group: $ResourceGroup" -ForegroundColor Gray
Write-Host "Location: $Location" -ForegroundColor Gray

# Check if logged into Azure CLI
Write-Host "`nChecking Azure CLI login..." -ForegroundColor Yellow
az account show | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Please run 'az login' first" -ForegroundColor Red
    exit 1
}

# Create Resource Group
Write-Host "`nCreating resource group..." -ForegroundColor Yellow
az group create `
    --name $ResourceGroup `
    --location $Location

# Create Static Web App for Frontend
Write-Host "`nCreating Azure Static Web App..." -ForegroundColor Yellow
az staticwebapp create `
    --name $StaticWebAppName `
    --resource-group $ResourceGroup `
    --location $Location `
    --sku Standard

# Get Static Web App deployment token
Write-Host "`nGetting deployment token..." -ForegroundColor Yellow
$DeploymentToken = az staticwebapp secrets list `
    --name $StaticWebAppName `
    --resource-group $ResourceGroup `
    --query "properties.apiKey" `
    --output tsv

# Deploy Frontend to Static Web App
Write-Host "`nDeploying Frontend..." -ForegroundColor Yellow
Set-Location "src\Workload\Frontend"
npm run build
if ($LASTEXITCODE -ne 0) {
    throw "Frontend build failed"
}

# Use Azure Static Web Apps CLI to deploy
npx @azure/static-web-apps-cli deploy `
    --deployment-token $DeploymentToken `
    --app-location "dist" `
    --output-location "dist"

Set-Location "..\..\..\"

# Create App Service Plan
Write-Host "`nCreating App Service Plan..." -ForegroundColor Yellow
az appservice plan create `
    --name $AppServicePlan `
    --resource-group $ResourceGroup `
    --location $Location `
    --sku B1 `
    --is-linux

# Create App Service for Backend
Write-Host "`nCreating App Service..." -ForegroundColor Yellow
az webapp create `
    --name $AppServiceName `
    --resource-group $ResourceGroup `
    --plan $AppServicePlan `
    --runtime "NODE:18-lts"

# Configure App Service settings
Write-Host "`nConfiguring App Service..." -ForegroundColor Yellow
az webapp config appsettings set `
    --name $AppServiceName `
    --resource-group $ResourceGroup `
    --settings `
        NODE_ENV=production `
        PORT=8080 `
        SKYNAV_EVENTHOUSE_CLUSTER_URL=`$SKYNAV_EVENTHOUSE_CLUSTER_URL `
        SKYNAV_EVENTHOUSE_DATABASE=`$SKYNAV_EVENTHOUSE_DATABASE `
        SKYNAV_ONTOLOGY_API_URL=`$SKYNAV_ONTOLOGY_API_URL `
        SKYNAV_ONTOLOGY_NAME=`$SKYNAV_ONTOLOGY_NAME `
        SKYNAV_AAD_CLIENT_ID=`$SKYNAV_AAD_CLIENT_ID `
        SKYNAV_AAD_TENANT_ID=`$SKYNAV_AAD_TENANT_ID

# Build and deploy Backend
Write-Host "`nDeploying Backend..." -ForegroundColor Yellow
Set-Location "src\Workload\Backend"
npm run build
if ($LASTEXITCODE -ne 0) {
    throw "Backend build failed"
}

# Create deployment package
Compress-Archive -Path "dist\*", "package.json" -DestinationPath "deploy.zip" -Force

# Deploy to App Service
az webapp deployment source config-zip `
    --name $AppServiceName `
    --resource-group $ResourceGroup `
    --src "deploy.zip"

Remove-Item "deploy.zip"
Set-Location "..\..\..\"

# Configure custom domain for Static Web App
Write-Host "`nConfiguring custom domain..." -ForegroundColor Yellow
az staticwebapp hostname set `
    --name $StaticWebAppName `
    --resource-group $ResourceGroup `
    --hostname $CustomDomain

# Get deployment URLs
$FrontendUrl = az staticwebapp show `
    --name $StaticWebAppName `
    --resource-group $ResourceGroup `
    --query "defaultHostname" `
    --output tsv

$BackendUrl = az webapp show `
    --name $AppServiceName `
    --resource-group $ResourceGroup `
    --query "defaultHostName" `
    --output tsv

Write-Host "`n✅ Deployment Complete!" -ForegroundColor Green
Write-Host "`nFrontend URL: https://$FrontendUrl" -ForegroundColor Cyan
Write-Host "Custom Domain: https://$CustomDomain" -ForegroundColor Cyan
Write-Host "Backend URL: https://$BackendUrl" -ForegroundColor Cyan
Write-Host "`nNext steps:" -ForegroundColor Yellow
Write-Host "1. Configure DNS for custom domain: $CustomDomain" -ForegroundColor Gray
Write-Host "2. Set environment variables in Azure Portal for sensitive values" -ForegroundColor Gray
Write-Host "3. Test the deployment" -ForegroundColor Gray
