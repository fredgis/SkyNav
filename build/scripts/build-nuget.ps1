# NuGet Package Build Script for SkyNav Agent Workload
# Creates a .nupkg containing Frontend, Backend, and Manifest

param(
    [string]$Version = "1.0.0",
    [string]$OutputDir = "build\output"
)

$ErrorActionPreference = "Stop"

Write-Host "Building SkyNav Agent NuGet Package v$Version" -ForegroundColor Cyan

# Create output directory
$OutputPath = Join-Path $PSScriptRoot "..\..\" $OutputDir
New-Item -ItemType Directory -Force -Path $OutputPath | Out-Null

# Build Frontend
Write-Host "`nBuilding Frontend..." -ForegroundColor Yellow
Set-Location "src\Workload\Frontend"
npm run build
if ($LASTEXITCODE -ne 0) {
    throw "Frontend build failed"
}
Set-Location "..\..\..\"

# Build Backend
Write-Host "`nBuilding Backend..." -ForegroundColor Yellow
Set-Location "src\Workload\Backend"
npm run build
if ($LASTEXITCODE -ne 0) {
    throw "Backend build failed"
}
Set-Location "..\..\..\"

# Create staging directory
$StagingDir = Join-Path $OutputPath "staging"
New-Item -ItemType Directory -Force -Path $StagingDir | Out-Null

# Copy Frontend dist
Write-Host "`nCopying Frontend..." -ForegroundColor Yellow
$FrontendDist = Join-Path $StagingDir "Frontend"
New-Item -ItemType Directory -Force -Path $FrontendDist | Out-Null
Copy-Item -Recurse "src\Workload\Frontend\dist\*" $FrontendDist

# Copy Backend dist
Write-Host "Copying Backend..." -ForegroundColor Yellow
$BackendDist = Join-Path $StagingDir "Backend"
New-Item -ItemType Directory -Force -Path $BackendDist | Out-Null
Copy-Item -Recurse "src\Workload\Backend\dist\*" $BackendDist

# Copy Manifest
Write-Host "Copying Manifest..." -ForegroundColor Yellow
$ManifestDir = Join-Path $StagingDir "Manifest"
New-Item -ItemType Directory -Force -Path $ManifestDir | Out-Null
Copy-Item -Recurse "src\Workload\Manifest\*" $ManifestDir

# Create .nuspec file
Write-Host "`nCreating .nuspec..." -ForegroundColor Yellow
$NuspecContent = @"
<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://schemas.microsoft.com/packaging/2010/07/nuspec.xsd">
  <metadata>
    <id>Org.SkyNavAgent</id>
    <version>$Version</version>
    <authors>SkyNav Team</authors>
    <description>SkyNav Fleet Management Workload for Microsoft Fabric</description>
    <requireLicenseAcceptance>false</requireLicenseAcceptance>
    <projectUrl>https://skynav.fredgis.com</projectUrl>
    <tags>fabric workload skynav balloon iot</tags>
  </metadata>
  <files>
    <file src="staging\**\*" target="content" />
  </files>
</package>
"@

$NuspecPath = Join-Path $OutputPath "Org.SkyNavAgent.nuspec"
$NuspecContent | Out-File -FilePath $NuspecPath -Encoding utf8

# Create NuGet package
Write-Host "`nCreating NuGet package..." -ForegroundColor Yellow
Set-Location $OutputPath
nuget pack "Org.SkyNavAgent.nuspec" -NoDefaultExcludes
if ($LASTEXITCODE -ne 0) {
    throw "NuGet pack failed"
}

Write-Host "`n✅ NuGet package created: $OutputPath\Org.SkyNavAgent.$Version.nupkg" -ForegroundColor Green

# Clean up staging
Remove-Item -Recurse -Force $StagingDir

Set-Location "..\..\..\"
