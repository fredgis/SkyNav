# SkyNav Fleet Manager for Microsoft Fabric

> **📘 Fabric Workload** — Built with the [Microsoft Fabric Extensibility Toolkit](https://learn.microsoft.com/en-us/fabric/extensibility-toolkit/extensibility-toolkit-overview). The frontend is hosted on Azure Static Web Apps, the backend on Azure App Service, and the workload is packaged as a NuGet and uploaded to the Fabric Admin Portal — the same workflow as [FabricPRA](https://github.com/fredgis/FabricPRA).

**Version 1.0.0** | Branch: `006-SkyNav-Agent` | Author: [@fredgis](https://github.com/fredgis)

A Microsoft Fabric workload for hot air balloon fleet management over the Loire Valley — interactive map with real-time telemetry, weather overlays, ontology viewer, and conversational AI agent.

---

## 🎯 Overview

SkyNav Fleet Manager enables operators to:

- **Track balloons in real time** on an interactive Leaflet map with custom SVG icons (airborne/grounded/alert/descending)
- **Visualize weather layers** — wind particles (canvas), radar overlay, temperature heatmap, cloud cover
- **Explore the Fabric IQ ontology** — graph view (d3-force) of Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow entities
- **Ask questions in natural language** via a conversational AI agent (CopilotKit sidebar)
- **Receive Fabric Activator alerts** pushed in real time to connected sessions via SSE

All AI agent tool calls are handled by the backend via **Azure OpenAI** with **4 direct tools** (fleet status, balloon detail, alerts, weather) querying the KQL Eventhouse. **3 MCP servers** (15 tools) exist as adjacent capabilities for extended scenarios.

### Component Responsibilities

| Component | Technology | Role |
|-----------|------------|------|
| **Frontend** | React + Leaflet + CopilotKit + Fluent UI v9 | Interactive map, weather layers, ontology viewer, agent chat sidebar. Hosted on Azure Static Web App at `skynav.fredgis.com`, loaded via iframe by Fabric. |
| **Backend** | Node.js 20 Express + TypeScript | CopilotRuntime (Azure OpenAI + direct KQL tools), JWT auth, webhook handler, ontology proxy, session registry |
| **MCP Servers** | 3 × stdio processes | skynav-data (7 KQL tools), skynav-ontology (5 Fabric IQ tools), skynav-wind (3 wind tools) — available for extended scenarios |
| **KQL Eventhouse** | Microsoft Fabric (PROVIDED) | `balloon_telemetry`, `weather_observations`, `flight_alerts` tables — source of truth |
| **Fabric IQ** | Microsoft Fabric (PROVIDED) | 6-entity ontology — read-only via REST API |
| **Entra ID** | OAuth 2.0 | Authentication & authorization |

---

## 🚀 Deployment Options

| Mode | Description | Documentation |
|------|-------------|---------------|
| **🤖 Automatisé** | Script PowerShell — déploiement complet en une commande | [`deployment_via_pshell.md`](./deployment_via_pshell.md) |
| **🎯 Ciblé** | Redéployer un seul composant (frontend, backend, nuget) | `.\build\scripts\deploy-skynav.ps1 -Only frontend` |
| **📝 Manuel** | Étape par étape — contrôle total | [Part 1: Installation](#-part-1-installation) ci-dessous |

```powershell
# Déploiement complet automatisé (première fois)
.\build\scripts\deploy-skynav.ps1 `
    -EventhouseClusterUrl "https://your-cluster.westeurope.kusto.data.microsoft.com" `
    -OntologyApiUrl "https://api.fabric.microsoft.com/v1/workspaces/YOUR-WORKSPACE-ID/iq"

# Redéploiement ciblé (après un changement)
.\build\scripts\deploy-skynav.ps1 -Only frontend   # UI uniquement
.\build\scripts\deploy-skynav.ps1 -Only backend    # API + MCP servers
.\build\scripts\deploy-skynav.ps1 -Only nuget      # Package Fabric
```

---

## 📦 Part 1: Installation (Manuel)

### Prerequisites

- **PowerShell 7+** (pwsh)
- **Node.js 20+** and npm
- **Azure subscription** with permissions to create resources
- **Microsoft Fabric workspace** with Admin access
- **Custom domain** verified in Microsoft Entra ID (required for Fabric workloads)
- **NuGet CLI** for building workload packages
- **Azure CLI** 2.60+ (`az login`)

### Step 1: Clone and Build

```powershell
# Clone repository
git clone https://github.com/fredgis/SkyNav.git
cd SkyNav
git checkout 006-SkyNav-Agent

# Install and build Frontend
cd src/Workload/Frontend
npm install
npm run build
cd ../../..

# Install and build Backend
cd src/Workload/Backend
npm install
npm run build
cd ../../..

# Install and build MCP Servers
cd src/mcp-servers
npm install
npm run build
cd ../..
```

### Step 2: Create Azure Resources

```powershell
# Create resource group
az group create --name rg-skynav-agent --location westeurope

# Create Static Web App for Frontend (served via iframe in Fabric)
az staticwebapp create `
  --name skynav-agent-frontend `
  --resource-group rg-skynav-agent `
  --location westeurope `
  --sku Standard

# Create App Service for Backend (Node.js Express)
az appservice plan create `
  --name plan-skynav-agent `
  --resource-group rg-skynav-agent `
  --sku P2v3 --is-linux

az webapp create `
  --name skynav-agent-backend `
  --resource-group rg-skynav-agent `
  --plan plan-skynav-agent `
  --runtime "NODE:20-lts"

# Enable Managed Identity on the backend App Service
az webapp identity assign --name skynav-agent-backend --resource-group rg-skynav-agent
```

> 💡 **Note**: The backend uses `DefaultAzureCredential` (Managed Identity) for KQL Eventhouse access and Fabric IQ Ontology API — no keys needed. The Managed Identity must have **Viewer** role on the Eventhouse database and **Member** (or Contributor) role on the Fabric workspace.

#### Grant KQL Eventhouse Access

The Managed Identity of the App Service needs read access to the KQL Eventhouse database:

```kql
// Run in your Eventhouse database
.add database <your-database-name> viewers ('aadapp=<managed-identity-client-id>;{tenant-id}')
```

> You can find the Managed Identity client ID via:
> ```powershell
> az webapp identity show --name skynav-agent-backend --resource-group rg-skynav-agent --query principalId -o tsv
> ```

#### Grant Fabric Workspace Access (Ontology / IQ API)

The Managed Identity of the App Service also needs access to the Fabric workspace containing the Knowledge Graph (IQ Ontology). The backend uses `DefaultAzureCredential` as fallback when the frontend doesn't forward a valid user token.

1. Go to **[app.fabric.microsoft.com](https://app.fabric.microsoft.com)**
2. Open the **workspace** containing the Knowledge Graph / Ontology item
3. **Settings** → **Manage access** → **Add people or groups**
4. Paste the **Principal ID** of the Managed Identity (same as above)
5. Select role **Member** (or **Contributor**)
6. Click **Add**

> ⚠️ Without this step, the Ontology tab will return **HTTP 401 Unauthorized** when loading entities.

### Step 3: Configure Microsoft Entra ID Application

1. **Register Application**
   - Go to Azure Portal → Microsoft Entra ID → App registrations → New registration
   - Name: `SkyNav Fleet Manager`
   - Supported account types: **Multitenant**
   - Note the **Application (client) ID** and **Tenant ID**

2. **Configure Authentication (SPA Platform)**
   - Go to Authentication → Add a platform → **Single-page application**
   - Add Redirect URIs:
     ```
     http://localhost:60006/close
     https://app.powerbi.com/workloadSignIn/{TENANT-ID}/Org.SkyNavAgent
     https://app.fabric.microsoft.com/workloadSignIn/{TENANT-ID}/Org.SkyNavAgent
     https://skynav.fredgis.com/close
     ```
   - Enable: ✅ Access tokens, ✅ ID tokens
   - Allow public client flows: **Yes**

3. **Configure API Permissions**
   - Add **Power BI Service** delegated permissions:
     - `Workspace.Read.All`
     - `Item.Read.All`
     - `Item.ReadWrite.All`
   - Grant admin consent

   ```powershell
   # Add permissions via CLI (replace YOUR-APP-CLIENT-ID)
   $APP_ID = "YOUR-APP-CLIENT-ID"
   $PBI_API = "00000009-0000-0000-c000-000000000000"

   # Get permission IDs from Power BI Service
   $PERMS = az ad sp list --filter "displayName eq 'Power BI Service'" `
     --query "[0].oauth2PermissionScopes" -o json | ConvertFrom-Json
   $WS_READ = ($PERMS | Where-Object { $_.value -eq 'Workspace.Read.All' }).id
   $ITEM_READ = ($PERMS | Where-Object { $_.value -eq 'Item.Read.All' }).id
   $ITEM_RW = ($PERMS | Where-Object { $_.value -eq 'Item.ReadWrite.All' }).id

   az ad app permission add --id $APP_ID --api $PBI_API `
     --api-permissions "$WS_READ=Scope" "$ITEM_READ=Scope" "$ITEM_RW=Scope"
   az ad app permission admin-consent --id $APP_ID
   ```

4. **No client secret needed** — JWT tokens are validated using JWKS public keys (jose library) fetched from Azure AD. The Backend uses `DefaultAzureCredential` (Managed Identity) for KQL access. No `SKYNAV_AAD_CLIENT_SECRET` required.

5. **Update WorkloadManifest.xml** with the App ID:
   ```powershell
   # Replace the AppId placeholder in the manifest
   $manifest = "src/Workload/Manifest/WorkloadManifest.xml"
   (Get-Content $manifest -Raw) -replace '<AppId>[^<]+</AppId>', '<AppId>YOUR-APP-CLIENT-ID</AppId>' |
     Set-Content $manifest -NoNewline
   ```
   Then rebuild and re-upload the NuGet package. For a manual manifest rebuild, prepare a staging folder that contains:
   ```text
   BE\
     WorkloadManifest.xml
     SkyNavDashboardItem.xml
   FE\
     Product.json
     SkyNavDashboardItem.json
   FE\assets\
     icon.png
     slide-1.png
     slide-2.png
     ...
   ```
   Then run:
   ```powershell
   cd build\manifest-upload
   nuget pack Org.SkyNavAgent.nuspec -OutputDirectory .
   # Upload Org.SkyNavAgent.1.0.0.nupkg to Fabric Admin Portal → Workload Publishing
   ```
   > 💡 The deploy script (`deploy-skynav.ps1`) does this automatically in Phase 2 + Phase 8. If you package manually, `nuget pack` only includes what is already present in `BE\` and `FE\` — it does not copy files from `src\Workload\Manifest\...` for you.

### Step 4: Configure Custom Domain

> ⚠️ **Required**: Fabric workloads require a verified custom domain for the frontend endpoint. Azure default URLs (`.azurestaticapps.net`) won't work.

1. **Verify domain in Entra ID**
   - Go to entra.microsoft.com → Identity → Settings → Domain names → Add custom domain
   - Add TXT record to your DNS to verify ownership

2. **Configure on Static Web App**
   - Azure Portal → Static Web App → Custom domains → Add
   - Add CNAME record: `skynav.fredgis.com` → `<app>.azurestaticapps.net`
   - This URL is referenced in the `WorkloadManifest.xml` as the `Frontend` endpoint

### Step 5: Update Workload Manifest

Edit `src/Workload/Manifest/WorkloadManifest.xml` — must follow the official XSD schema (`WorkloadManifestConfiguration` root element with `SchemaVersion` attribute):

```xml
<?xml version="1.0" encoding="utf-8"?>
<WorkloadManifestConfiguration SchemaVersion="2.0.0">
  <Workload WorkloadName="Org.SkyNavAgent" HostingType="FERemote">
    <Version>1.0.0</Version>
    <RemoteServiceConfiguration>
      <CloudServiceConfiguration>
        <Cloud>Public</Cloud>
        <AADFEApp>
          <AppId>YOUR-ENTRA-APP-CLIENT-ID</AppId>
        </AADFEApp>
        <EnableSandboxRelaxation>false</EnableSandboxRelaxation>
        <Endpoints>
          <ServiceEndpoint>
            <Name>Frontend</Name>
            <Url>https://skynav.fredgis.com</Url>
            <IsEndpointResolutionService>false</IsEndpointResolutionService>
          </ServiceEndpoint>
        </Endpoints>
      </CloudServiceConfiguration>
    </RemoteServiceConfiguration>
  </Workload>
</WorkloadManifestConfiguration>
```

Also edit `src/Workload/Manifest/items/SkyNavDashboard/SkyNavDashboardItem.xml` — must follow `ItemDefinition.xsd`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<ItemManifestConfiguration SchemaVersion="2.0.0">
  <Item TypeName="Org.SkyNavAgent.SkyNavDashboard" Category="Data">
    <Workload WorkloadName="Org.SkyNavAgent" />
  </Item>
</ItemManifestConfiguration>
```

> ⚠️ **Critical**: The root elements MUST be `WorkloadManifestConfiguration` and `ItemManifestConfiguration` (not `WorkloadManifest` or `ItemDefinition`). The `SchemaVersion="2.0.0"` attribute is required on both. The online docs at learn.microsoft.com may show outdated formats — the XSD from the [Fabric tools workload repo](https://github.com/microsoft/Microsoft-Fabric-tools-workload) is the source of truth.

### Step 6: Configure and Deploy Backend

**Backend Environment Variables:**

| Variable | Required | Description |
|----------|----------|-------------|
| `NODE_ENV` | ✅ | `development` — auth bypassed, recommended for demos. Set to `production` to enforce JWT (see [Authentication Flow](#authentication-flow)) |
| `PORT` | ✅ | `8080` (App Service default) |
| `SKYNAV_EVENTHOUSE_CLUSTER_URL` | ✅ | KQL Eventhouse cluster endpoint (e.g. `https://skynav-eh.westeurope.kusto.data.microsoft.com`) |
| `SKYNAV_EVENTHOUSE_DATABASE` | ✅ | KQL database name |
| `SKYNAV_ONTOLOGY_API_URL` | ✅ | Fabric Knowledge Graph item URL (e.g. `https://api.fabric.microsoft.com/v1/workspaces/{wsId}/items/{itemId}`) |
| `SKYNAV_ONTOLOGY_NAME` | ✅ | Ontology name |
| `SKYNAV_AAD_CLIENT_ID` | ✅ | Entra ID app client ID (JWKS audience validation) |
| `SKYNAV_AAD_TENANT_ID` | ✅ | Entra ID tenant ID (JWKS endpoint + issuer) |
| `SKYNAV_WEBHOOK_SECRET` | ✅ | HMAC secret for Fabric Activator webhook authentication |
| `SKYNAV_DOMAIN` | ✅ | `skynav.fredgis.com` |
| `SKYNAV_AZURE_OPENAI_ENDPOINT` | ✅ | Azure OpenAI endpoint (e.g. `https://fgiai.cognitiveservices.azure.com`) |
| `SKYNAV_AZURE_OPENAI_MODEL` | ❌ | Model deployment name (default: `gpt-5.2`) |

```powershell
# Generate a webhook HMAC secret
$WEBHOOK_SECRET = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })
Write-Host "Webhook Secret: $WEBHOOK_SECRET — save this value!"

# Configure environment variables on App Service
az webapp config appsettings set `
  --name skynav-agent-backend `
  --resource-group rg-skynav-agent `
  --settings `
    SCM_DO_BUILD_DURING_DEPLOYMENT=false `
    NODE_ENV=development `
    PORT=8080 `
    SKYNAV_EVENTHOUSE_CLUSTER_URL="https://your-eventhouse.westeurope.kusto.data.microsoft.com" `
    SKYNAV_EVENTHOUSE_DATABASE="your-kql-database-name" `
    SKYNAV_ONTOLOGY_API_URL="https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/items/{itemId}" `
    SKYNAV_ONTOLOGY_NAME="your-ontology-name" `
    SKYNAV_AAD_CLIENT_ID="your-app-client-id" `
    SKYNAV_AAD_TENANT_ID="your-tenant-id" `
    SKYNAV_WEBHOOK_SECRET="$WEBHOOK_SECRET" `
    SKYNAV_DOMAIN="skynav.fredgis.com" `
    SKYNAV_AZURE_OPENAI_ENDPOINT="https://fgiai.cognitiveservices.azure.com" `
    SKYNAV_AZURE_OPENAI_MODEL="gpt-5.2"

# Grant Cognitive Services User role to Managed Identity (for Azure OpenAI keyless auth)
$MI_PRINCIPAL_ID = (az webapp identity show --name skynav-agent-backend --resource-group rg-skynav-agent --query principalId -o tsv)
az role assignment create `
  --role "Cognitive Services User" `
  --assignee-object-id $MI_PRINCIPAL_ID `
  --assignee-principal-type ServicePrincipal `
  --scope "/subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.CognitiveServices/accounts/{aoai-name}"

# Grant Fabric Workspace Member role to Managed Identity (for Ontology / IQ API access)
# This must be done manually in Fabric Portal:
#   → app.fabric.microsoft.com → Workspace Settings → Manage access
#   → Add the MI Principal ID ($MI_PRINCIPAL_ID) as Member or Contributor

# Configure startup command
az webapp config set `
  --name skynav-agent-backend `
  --resource-group rg-skynav-agent `
  --startup-file "node dist/index.js"

# Build and package Backend (must include node_modules + MCP servers)
cd src/Workload/Backend
npm ci                # install ALL deps (including devDeps like typescript)
npm run build         # compile TypeScript → dist/
npm ci --omit=dev     # re-install without devDeps (lighter node_modules for zip)

# Create deployment staging directory (robocopy is much faster than Copy-Item for node_modules)
$staging = "$env:TEMP\skynav-deploy"
if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
New-Item $staging -ItemType Directory -Force | Out-Null
robocopy dist "$staging\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
robocopy node_modules "$staging\node_modules" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Copy-Item package.json "$staging\package.json"

# Include MCP servers (backend spawns them as child processes)
New-Item "$staging\mcp-servers" -ItemType Directory -Force | Out-Null
robocopy ..\..\mcp-servers\dist "$staging\mcp-servers\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Copy-Item ..\..\mcp-servers\package.json "$staging\mcp-servers\package.json"

# Include shared types and MCP config
robocopy ..\..\shared "$staging\shared" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Copy-Item ..\..\mcp.json "$staging\mcp.json" -ErrorAction SilentlyContinue
Copy-Item ..\..\AGENTS.md "$staging\AGENTS.md"   # Agent system prompt

# Create ZIP (use tar — much faster than Compress-Archive for node_modules)
$zipPath = "$env:TEMP\backend.zip"
Remove-Item $zipPath -ErrorAction SilentlyContinue
Push-Location $staging
tar -cf $zipPath --format=zip .
Pop-Location

# Deploy
az webapp deploy `
  --name skynav-agent-backend `
  --resource-group rg-skynav-agent `
  --src-path $zipPath `
  --type zip `
  --clean true

# Cleanup
Remove-Item $zipPath, $staging -Recurse -Force
cd ../../..
```

> ⚠️ **Important**: The backend ZIP must include `node_modules/` (Oryx build is disabled) and the MCP servers (`mcp-servers/dist/`) because the backend spawns them as stdio child processes at runtime.

#### Quick Redeploy (code changes only — no dependency changes)

When only TypeScript / config files changed (no `package.json` edits), you can skip `node_modules` for a much faster deploy (~30 s vs ~12 min):

```powershell
cd src/Workload/Backend
npm run build         # requires devDeps — if tsc is missing, run `npm ci` first

# Package ALL code artifacts (everything except node_modules)
$tmp = "$env:TEMP\skynav-quick"
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
New-Item $tmp -ItemType Directory -Force | Out-Null
robocopy dist "$tmp\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Copy-Item package.json "$tmp\package.json"

# MCP servers (backend spawns them as child processes)
New-Item "$tmp\mcp-servers" -ItemType Directory -Force | Out-Null
robocopy ..\..\mcp-servers\dist "$tmp\mcp-servers\dist" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Copy-Item ..\..\mcp-servers\package.json "$tmp\mcp-servers\package.json"

# Shared types + configs
robocopy ..\..\shared "$tmp\shared" /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Copy-Item ..\..\mcp.json "$tmp\mcp.json" -ErrorAction SilentlyContinue
Copy-Item ..\..\AGENTS.md "$tmp\AGENTS.md"

Push-Location $tmp
tar -cf $env:TEMP\backend-patch.zip --format=zip .
Pop-Location
Remove-Item $tmp -Recurse -Force

# Deploy WITHOUT --clean (preserves existing node_modules on App Service)
az webapp deploy `
  --name skynav-agent-backend `
  --resource-group rg-skynav-agent `
  --src-path $env:TEMP\backend-patch.zip `
  --type zip
```

> ℹ️ **Full vs Delta deploy**: Use the full deploy (Step 6 above, with `--clean true` and `node_modules`) only when dependencies change in `package.json`. The delta deploy overlays the zip on existing files — `node_modules/` is preserved from the last full deploy. Do NOT use `--clean true` with a delta zip or the app will crash (missing modules).

### Step 7: Deploy Frontend to Static Web App

The frontend is hosted on Azure Static Web Apps. Fabric loads it via an iframe (the URL configured in `WorkloadManifest.xml`).

```powershell
# Build frontend with backend URL (VITE_API_URL must NOT include trailing /api)
cd src/Workload/Frontend
# .env.production is already committed with the correct value — no need to recreate it.
# If missing: echo "VITE_API_URL=https://skynav-agent-backend.azurewebsites.net" > .env.production
npm run build

# Create zip and upload to Azure Cloud Shell (click Upload icon in toolbar)
Compress-Archive -Path .\dist\* -DestinationPath frontend-dist.zip -Force

# Then in Azure Cloud Shell (PowerShell):
cd ~
rm -rf frontend-dist
unzip frontend-dist.zip -d frontend-dist
$TOKEN = az staticwebapp secrets list `
  --name skynav-agent-frontend `
  --resource-group rg-skynav-agent `
  --query "properties.apiKey" -o tsv
npx @azure/static-web-apps-cli deploy ./frontend-dist --deployment-token $TOKEN --env production
```

> 💡 **Frontend-only updates**: To redeploy the frontend only, repeat Step 7. The NuGet only needs re-upload if the manifest or item definitions change.

### Step 8: Build and Upload Workload Package (NuGet)

The NuGet package contains the workload manifest, item definitions, and assets. It tells Fabric where to load the frontend iframe from.

```powershell
# Option A: Use the automated deployment script
.\build\scripts\deploy-skynav.ps1

# Option B: Manual manifest packaging
# 1. Create a staging folder, for example:
#    build\manifest-upload\
#       BE\
#       FE\
#       FE\assets\
#
# 2. Copy files:
#    src\Workload\Manifest\WorkloadManifest.xml           -> BE\
#    src\Workload\Manifest\items\*.xml                    -> BE\
#    src\Workload\Manifest\Product.json                   -> FE\
#    src\Workload\Manifest\items\*.json                   -> FE\
#    src\Workload\Manifest\assets\*.png|*.jpg|*.jpeg     -> FE\assets\
#
# 3. Ensure the .nuspec references:
#    <file src="BE\**\*" target="BE" />
#    <file src="FE\**\*" target="FE" />
#
# 4. Pack from the staging folder:
cd build\manifest-upload
nuget pack Org.SkyNavAgent.nuspec -OutputDirectory .
# Output: Org.SkyNavAgent.1.0.0.nupkg

# 5. Upload to Fabric Admin Portal
#    admin.fabric.microsoft.com → Workload Publishing → Upload
#    File: Org.SkyNavAgent.1.0.0.nupkg
```

> 💡 **Version**: Increment the `<version>` in the `.nuspec` before each upload (e.g., `1.0.0` → `1.0.1`).
>
> 💡 **Important**: For manual packaging, the working package structure is `FE\assets\...` (lowercase `assets`) to match references like `assets/icon.png` and `assets/slide-1.png` in `Product.json`.

### Step 9: Enable Workload in Fabric

1. Go to **Fabric Admin Portal** → **Tenant Settings**
2. Enable **"Additional workloads"** or **"Capacity admins can add additional workloads"**
3. In your **Capacity Settings**, enable the `Org.SkyNavAgent` workload
4. Refresh Fabric portal — **SkyNav Fleet Manager** should appear in the Create menu

### Step 10: Configure Fabric Activator (Optional)

To receive real-time alerts from Fabric Activator (e.g., altitude anomalies, geofence violations):

1. In your Fabric workspace, create an **Activator** on the `flight_alerts` table
2. Set the webhook action URL:
   ```
   https://skynav-agent-backend.azurewebsites.net/api/webhook/activator
   ```
3. Set the header `X-Webhook-Secret` to the same value as `SKYNAV_WEBHOOK_SECRET`
4. Alerts will be pushed to connected agent sessions via SSE in real time

### Step 11: Verify Deployment

1. Open a Fabric workspace
2. Click **+ New** → **SkyNav Dashboard** should appear under SkyNav Fleet Manager
3. The workload iframe loads `https://skynav.fredgis.com`
4. ✅ Map should display balloons from KQL Eventhouse
5. ✅ Agent sidebar should respond to queries like "Show me balloon B-001"
6. ✅ Weather layers should toggle on/off
7. ✅ Ontology tab should display the entity graph

---

## 🏗️ Part 2: Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph FabricPortal[" Microsoft Fabric Portal "]
        FabricUI["Fabric UI Shell"]
        Eventhouse[("KQL Eventhouse<br/>balloon_telemetry<br/>weather_observations<br/>flight_alerts")]
        FabricIQ["Fabric IQ Ontology<br/>6 entities"]
        Activator["Fabric Activator<br/>Alert rules"]
    end

    subgraph Workload[" SkyNav Fleet Manager Workload "]
        Frontend["React Frontend<br/>Azure Static Web App<br/>skynav.fredgis.com"]
        Backend["Node.js Express Backend<br/>Azure App Service"]
    end

    subgraph MCPServers[" MCP Servers — stdio (adjacent capabilities) "]
        DataMCP["skynav-data-mcp<br/>7 KQL tools"]
        OntologyMCP["skynav-ontology-mcp<br/>5 Fabric IQ tools"]
        WindMCP["skynav-wind-mcp<br/>3 wind tools"]
    end

    subgraph ExternalAPIs[" External APIs "]
        OpenMeteo["Open-Meteo"]
        NOAA["NOAA GFS"]
    end

    EntraID["Microsoft Entra ID"]

    FabricUI -->|iframe| Frontend
    Frontend -->|CopilotKit protocol| Backend
    Backend -->|CopilotRuntime + MCP stdio| DataMCP & OntologyMCP & WindMCP & MeteoMCP
    DataMCP -->|KQL queries| Eventhouse
    OntologyMCP -->|REST API| FabricIQ
    WindMCP -->|HTTP| OpenMeteo
    MeteoMCP -->|HTTP| OpenMeteo
    Activator -->|webhook| Backend
    Frontend -.->|Token| EntraID

    %% Subgraphs — transparent containers
    style FabricPortal fill:transparent,stroke:#1565c0,stroke-width:2px,color:#1565c0
    style Workload fill:transparent,stroke:#2ea44f,stroke-width:2px,color:#2ea44f
    style MCPServers fill:transparent,stroke:#8957e5,stroke-width:2px,color:#8957e5
    style ExternalAPIs fill:transparent,stroke:#6e5494,stroke-width:2px,color:#6e5494

    %% Nodes — bold colored fills
    style FabricUI fill:#1565c0,stroke:#0d47a1,color:#fff
    style Eventhouse fill:#1565c0,stroke:#0d47a1,color:#fff
    style FabricIQ fill:#8957e5,stroke:#6e40c9,color:#fff
    style Activator fill:#d73a49,stroke:#b31d28,color:#fff
    style Frontend fill:#2ea44f,stroke:#238636,color:#fff
    style Backend fill:#e36209,stroke:#c24e00,color:#fff
    style DataMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style OntologyMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style WindMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style MeteoMCP fill:#8957e5,stroke:#6e40c9,color:#fff
    style OpenMeteo fill:#6e5494,stroke:#553c7b,color:#fff
    style NOAA fill:#6e5494,stroke:#553c7b,color:#fff
    style EntraID fill:#2ea44f,stroke:#238636,color:#fff
```

### Authentication Flow

The backend supports two authentication modes, controlled by `NODE_ENV`:

| Mode | `NODE_ENV` | Behavior |
|------|-----------|----------|
| **Development** | `development` | Auth **bypassed** — JWT verification skipped. If a real Bearer token is present in the request, it is **forwarded** to upstream APIs (Fabric IQ, KQL). Otherwise a stub token is used. Ideal for demos inside the Fabric iframe. |
| **Production** | `production` | Auth **enforced** — every request must include a `Bearer` JWT in the `Authorization` header. The token is validated against Microsoft Entra ID JWKS public keys. |

**For demos and PoCs, keep `NODE_ENV=development`.** There is no functional difference other than authentication enforcement.

#### Production auth (for reference)

When `NODE_ENV=production`, the middleware (`fabric-auth.ts`) performs the following:

1. Extracts the `Bearer` token from the `Authorization` header
2. Fetches JWKS public keys from `https://login.microsoftonline.com/{SKYNAV_AAD_TENANT_ID}/discovery/v2.0/keys`
3. Validates the JWT signature (RS256), issuer, audience (`SKYNAV_AAD_CLIENT_ID`), and expiry
4. Injects the authenticated identity into the request context

The frontend obtains this token via the Fabric Workload SDK:

```typescript
const token = await workloadClient.auth.acquireAccessToken({
  additionalScopesToConsent: [],
  claimsForConditionalAccessPolicy: "",
});
// Pass as: Authorization: Bearer <token.token>
```

> **⚠️ Note:** Enabling production auth requires the frontend to forward the Fabric JWT on every API call (including CopilotKit WebSocket). This is non-trivial and not needed for a demo.

### Data Flow

```mermaid
sequenceDiagram
    autonumber
    participant User
    participant Frontend
    participant Backend
    participant Runtime as CopilotRuntime
    participant MCP as MCP Servers
    participant KQL as Eventhouse

    User->>Frontend: Open SkyNav Dashboard
    Frontend->>Backend: CopilotKit connect (with JWT)
    Backend->>Backend: Validate JWT (fabric-auth.ts)

    User->>Frontend: "Show me all active balloons"
    Frontend->>Backend: CopilotKit message
    Backend->>Runtime: Forward to CopilotRuntime
    Runtime->>MCP: tool_call → skynav-data.get_fleet_status
    MCP->>KQL: KQL query (sanitized)
    KQL-->>MCP: Telemetry rows
    MCP-->>Runtime: JSON result
    Runtime-->>Backend: STATE_DELTA (balloons array)
    Backend-->>Frontend: CopilotKit SSE events
    Frontend->>Frontend: useFleetState → FleetMap renders balloons

    User->>Frontend: Click balloon B-001
    Frontend->>Backend: CopilotKit message
    Runtime->>MCP: tool_call → skynav-data.get_balloon_detail
    MCP->>KQL: KQL query (balloon_id validated)
    KQL-->>MCP: Detail row
    Runtime-->>Frontend: GenerativeUI card (BalloonDetail)
```

### Key Technologies

| Technology | Purpose |
|------------|---------|
| `@ms-fabric/workload-client` | Fabric Workload SDK for authentication and events |
| `@copilotkit/react-core` + `@copilotkit/react-ui` | Conversational AI sidebar (chat, suggestions, generative UI) |
| `@modelcontextprotocol/sdk` | MCP server framework for tool registration |
| `leaflet` + `react-leaflet` | Interactive map with custom markers and layers |
| `d3-force` | Force-directed graph for ontology visualization |
| `@azure/data-explorer` + `@azure/identity` | KQL queries with Managed Identity auth |
| `express` | Backend HTTP framework |
| `vitest` + `@testing-library/react` + `msw` | Testing (unit, integration, HTTP mocking) |
| `vite` | Frontend build tooling |
| `TypeScript` | Type safety (frontend + backend + MCP, strict mode, no `any`) |

### Deployment Dependency Graph

```mermaid
flowchart TD
    classDef prereq fill:#1a1a2e,stroke:#e94560,color:#eee,stroke-width:2px
    classDef azure fill:#0f3460,stroke:#16c79a,color:#eee,stroke-width:2px
    classDef config fill:#1a1a2e,stroke:#f5a623,color:#eee,stroke-width:2px
    classDef build fill:#162447,stroke:#51c4d3,color:#eee,stroke-width:2px
    classDef deploy fill:#1b1b2f,stroke:#e43f5a,color:#eee,stroke-width:2px
    classDef fabric fill:#0d7377,stroke:#14ffec,color:#eee,stroke-width:2px

    %% ── Phase 0: Pre-requisites ──────────────────────
    DOMAIN["🌐 Custom Domain<br/>Verified in Entra ID"]:::prereq
    ENTRA["🔐 Entra ID OAuth App<br/>SPA · multitenant<br/>→ CLIENT_ID + TENANT_ID"]:::prereq
    FABRIC_WS["📦 Fabric Workspace<br/>Eventhouse + IQ Ontology<br/>(provided — not created)"]:::prereq
    SECRET["🔑 Webhook HMAC Secret<br/>openssl rand -hex 32"]:::prereq

    %% ── Phase 1: Azure Infrastructure ────────────────
    RG["☁️ Resource Group<br/>rg-skynav-agent"]:::azure
    PLAN["⚙️ App Service Plan<br/>P2v3 · Linux · Node 20"]:::azure
    APPSVC["🖥️ App Service<br/>skynav-agent-backend"]:::azure
    MI["🪪 Managed Identity<br/>System-assigned on App Service"]:::azure
    KQL_ROLE["📊 KQL Viewer Role<br/>Grant MI on Eventhouse"]:::azure
    IQ_ROLE["🏢 Fabric Workspace Role<br/>Grant MI Member on Workspace"]:::azure
    SWA["🌍 Static Web App<br/>Standard tier"]:::azure
    SWA_DOMAIN["🔗 Custom Domain Binding<br/>CNAME → Static Web App"]:::azure

    %% ── Phase 2: Configuration ───────────────────────
    ENV_VARS["📋 Backend Env Vars<br/>NODE_ENV · PORT<br/>EVENTHOUSE_* · ONTOLOGY_*<br/>AAD_* · WEBHOOK_SECRET · DOMAIN"]:::config
    MANIFEST["📄 WorkloadManifest.xml<br/>AAD App ID + custom domain<br/>+ Product.json"]:::config

    %% ── Phase 3: Build ───────────────────────────────
    BUILD_FE["🔨 Build Frontend<br/>npm install && npm run build<br/>→ dist/"]:::build
    BUILD_BE["🔨 Build Backend<br/>npm install && npm run build<br/>→ dist/"]:::build
    BUILD_MCP["🔨 Build MCP Servers<br/>npm install && npm run build<br/>→ dist/"]:::build
    BUILD_NUGET["📦 Build NuGet Package<br/>nuget pack<br/>→ Org.SkyNavAgent.1.0.0.nupkg"]:::build

    %% ── Phase 4: Deploy ──────────────────────────────
    DEPLOY_BE["🚀 Deploy Backend<br/>ZIP → App Service"]:::deploy
    DEPLOY_FE["🚀 Deploy Frontend<br/>dist/ → Static Web App"]:::deploy
    UPLOAD_NUGET["📤 Upload NuGet<br/>Fabric Admin Portal<br/>→ Workload Publishing"]:::deploy

    %% ── Phase 5: Fabric Activation ───────────────────
    ENABLE_WL["✅ Enable Workload<br/>Fabric Capacity Settings<br/>→ Org.SkyNavAgent"]:::fabric
    ACTIVATOR["⚡ Configure Activator<br/>(optional)<br/>Webhook → /api/webhook/activator"]:::fabric
    VERIFY["🧪 Verify Deployment<br/>GET /health · agent chat<br/>map · ontology · weather"]:::fabric

    %% ── Dependency Edges ─────────────────────────────

    %% Pre-reqs → Azure
    DOMAIN --> SWA_DOMAIN
    DOMAIN --> MANIFEST
    ENTRA --> ENV_VARS
    ENTRA --> MANIFEST
    FABRIC_WS --> KQL_ROLE
    FABRIC_WS --> IQ_ROLE
    SECRET --> ENV_VARS

    %% Azure infra chain
    RG --> PLAN --> APPSVC --> MI --> KQL_ROLE
    MI --> IQ_ROLE
    RG --> SWA --> SWA_DOMAIN

    %% Config
    APPSVC --> ENV_VARS
    KQL_ROLE --> ENV_VARS
    IQ_ROLE --> ENV_VARS

    %% Builds (parallel, no deps between them)
    ENV_VARS --> BUILD_BE
    ENV_VARS --> BUILD_FE
    BUILD_BE --> BUILD_MCP

    %% NuGet needs manifest + frontend
    MANIFEST --> BUILD_NUGET
    BUILD_FE --> BUILD_NUGET

    %% Deploy
    BUILD_BE --> DEPLOY_BE
    BUILD_MCP --> DEPLOY_BE
    SWA_DOMAIN --> DEPLOY_FE
    BUILD_FE --> DEPLOY_FE
    BUILD_NUGET --> UPLOAD_NUGET

    %% Activation
    DEPLOY_BE --> ENABLE_WL
    DEPLOY_FE --> ENABLE_WL
    UPLOAD_NUGET --> ENABLE_WL

    %% Post-activation
    ENABLE_WL --> VERIFY
    ENABLE_WL --> ACTIVATOR
    SECRET --> ACTIVATOR
```

> **Legend** — 🔴 Pre-requisites · 🟢 Azure infra · 🟡 Config · 🔵 Build · 🔴 Deploy · 🟦 Fabric activation
>
> **Critical path**: Custom Domain → SWA binding → Frontend Deploy → NuGet → Enable Workload.
> Frontend and Backend builds are parallelizable once env vars are set.

---

## 🧪 Part 3: Testing

### Run All Tests

```powershell
# Frontend (Vitest + React Testing Library + jsdom)
cd src/Workload/Frontend && npm test

# Backend (Vitest + supertest)
cd src/Workload/Backend && npm test

# MCP Servers (Vitest + MSW)
cd src/mcp-servers && npm test
```

### Watch Mode

```powershell
cd src/Workload/Frontend && npm run test:watch
cd src/Workload/Backend && npm run test:watch
cd src/mcp-servers && npm run test:watch
```

### Coverage Thresholds

Frontend enforces 80% on statements, branches, functions, and lines (configured in `vite.config.ts`).

### Type-Check All Packages

```powershell
cd src/Workload/Frontend && npm run typecheck
cd src/Workload/Backend && npm run typecheck
cd src/mcp-servers && npm run typecheck
```

### Lint

```powershell
cd src/Workload/Frontend && npm run lint
cd src/Workload/Backend && npm run lint
cd src/mcp-servers && npm run lint
```

### Test an MCP Server in Isolation

```powershell
cd src/mcp-servers
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node skynav-wind/index.js
```

---

## 🖥️ Part 4: Local Development

### Quick Start (5 minutes)

```powershell
# 1. Clone & checkout
git clone https://github.com/fredgis/SkyNav.git
cd SkyNav && git checkout 006-SkyNav-Agent

# 2. Configure
cp src/.env.example src/.env
# Edit src/.env with your Eventhouse and Entra ID values

# 3. Install (3 packages)
cd src/Workload/Frontend && npm install && cd ../../..
cd src/Workload/Backend && npm install && cd ../../..
cd src/mcp-servers && npm install && cd ../..

# 4. Start (2 terminals)
# Terminal 1 — Backend on :5002
cd src/Workload/Backend && npm run dev

# Terminal 2 — Frontend on :60006
cd src/Workload/Frontend && npm run dev

# 5. Open http://localhost:60006
```

The Vite dev server proxies `/api/*` to `http://localhost:5002` automatically.

> **Note**: Without a Fabric workspace, the iframe context won't be available. The map and agent work, but `useFabricContext` returns defaults.

---

## 📁 Part 5: Project Structure

```
SkyNav/
├── src/
│   ├── .env.example                         # Environment variable template
│   ├── mcp.json                             # MCP server configuration (3 servers)
│   ├── AGENTS.md                            # Agent system instructions
│   ├── shared/
│   │   ├── types.ts                         # Canonical BalloonTelemetry (14 fields) + all interfaces
│   │   └── ttl-cache.ts                     # Bounded TTL cache (maxSize 200)
│   ├── mcp-servers/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vitest.config.ts
│   │   ├── skynav-data/                     # 7 tools: fleet, balloon, history, alerts, landing, flight, notams
│   │   │   ├── index.ts                     # MCP server entry
│   │   │   ├── kql-executor.ts              # KQL client (withTokenCredential)
│   │   │   ├── kql-sanitizer.ts             # Input validation (regex + escape)
│   │   │   └── tools/                       # One file per tool
│   │   ├── skynav-ontology/                 # 5 tools: entities, detail, relationships, search, zones
│   │   │   ├── index.ts
│   │   │   └── fabric-iq-client.ts          # Fabric IQ REST client (bounded cache)
│   │   └── skynav-wind/                     # 3 tools: profile, grid, altitude
│   │       └── index.ts
│   └── Workload/
│       ├── Frontend/
│       │   ├── package.json
│       │   ├── vite.config.ts               # Dev on :60006, proxy /api → :5002
│       │   ├── tsconfig.json
│       │   ├── index.html
│       │   └── src/
│       │       ├── App.tsx                  # Main layout: map + agent + ontology tabs
│       │       ├── components/
│       │       │   ├── FleetMap.tsx          # Leaflet MapContainer
│       │       │   ├── BalloonIcon.tsx       # 4 SVG variants
│       │       │   ├── BalloonMarker.tsx     # Custom L.divIcon marker
│       │       │   ├── BalloonDetail.tsx     # Detail panel (4 tabs)
│       │       │   ├── FlightPath.tsx        # Polyline history
│       │       │   ├── FlightProjection.tsx  # Projected path
│       │       │   ├── WindLayer.tsx         # Canvas particle animation
│       │       │   ├── RadarOverlay.tsx      # Precipitation radar
│       │       │   ├── TemperatureHeatmap.tsx
│       │       │   ├── CloudCoverOverlay.tsx
│       │       │   ├── WeatherLegend.tsx
│       │       │   ├── WeatherToolbar.tsx
│       │       │   ├── OntologyViewer.tsx    # Tab container
│       │       │   ├── OntologyGraph.tsx     # d3-force graph (useRef + rAF)
│       │       │   ├── OntologyDetail.tsx
│       │       │   ├── OntologySearch.tsx
│       │       │   ├── AgentSidebar.tsx      # CopilotKit chat panel
│       │       │   ├── GenerativeUI.tsx      # 4 card types (fleet, balloon, weather, flight plan)
│       │       │   └── AppWithCopilot.tsx    # CopilotKit provider wrapper
│       │       └── hooks/
│       │           ├── useTelemetry.ts       # WebSocket + exponential backoff
│       │           ├── useFleetState.ts      # useCoAgent (stale-closure-safe)
│       │           ├── useChatSuggestions.ts
│       │           └── useFabricContext.ts
│       ├── Backend/
│       │   ├── package.json
│       │   ├── tsconfig.json                # ESM (NodeNext)
│       │   └── src/
│       │       ├── index.ts                 # Express + CORS + auth middleware
│       │       ├── agents/
│       │       │   └── copilotkit.ts        # CopilotRuntime + OpenAIAdapter (Azure OpenAI)
│       │       ├── routes/
│       │       │   ├── copilotkit.ts        # SSE endpoint for CopilotKit
│       │       │   ├── telemetry.ts
│       │       │   ├── webhook.ts           # Fabric Activator webhook
│       │       │   └── ontology.ts          # Proxy with input validation
│       │       └── middleware/
│       │           ├── fabric-auth.ts       # JWT validation
│       │           ├── webhook-auth.ts      # HMAC validation
│       │           └── session-registry.ts  # SSE broadcast
│       └── Manifest/
│           ├── WorkloadManifest.xml
│           ├── Product.json
│           ├── assets/
│           └── items/
├── build/
│   └── scripts/
│       └── deploy-skynav.ps1                # Automated deployment (Azure + Fabric)
└── specs/
    └── 006-skynav-agent/
        ├── README.md                        # This file
        ├── plan.md                          # Development plan (8 phases)
        ├── architecture.md                  # Architecture with 7 Mermaid diagrams
        ├── code-review.md                   # Adversarial review results (22+12 fixes)
        ├── stats.md                         # Project statistics
        └── contracts/                       # Interface contracts (5 files)
```

---

## ⚠️ Production Hardening Checklist

| Priority | Area | Status | Detail |
|----------|------|--------|--------|
| ~~🔴 Critical~~ | **JWT Validation** | ✅ Implemented | `jose` JWKS validation against Entra ID, RS256 signature + issuer + audience |
| ~~🔴 Critical~~ | **NODE_ENV Strict** | ✅ Implemented | Auth bypass only in explicit `development` mode — default-deny in unknown environments |
| ~~🟠 High~~ | **Rate Limiting** | ✅ Implemented | `express-rate-limit` on `/api/copilotkit` (10/min) + `/api/webhook` (30/min) |
| ~~🟠 High~~ | **Audience Guard** | ✅ Implemented | `SKYNAV_AAD_CLIENT_ID` null check before `jwtVerify` — prevents any-tenant JWT acceptance |
| ~~🟡 Medium~~ | **Health Check** | ✅ Implemented | Deep `/health` checks KQL, Fabric IQ, MCP config, env vars — returns 200/503 |
| ~~🟡 Medium~~ | **Ontology Auth** | ✅ Implemented | `fabricAuthMiddleware` added to `/api/ontology` route (no longer duplicated) |
| ~~🟡 Medium~~ | **No Client Secrets** | ✅ Implemented | JWT via JWKS public keys, KQL via Managed Identity, Azure OpenAI via `DefaultAzureCredential` — zero API keys in config |
| ~~🟡 Medium~~ | **Trust Proxy** | ✅ Implemented | `app.set("trust proxy", 1)` — rate limiter uses real client IP behind Azure App Service |
| ~~🟡 Medium~~ | **Timing-Safe Secret** | ✅ Implemented | `crypto.timingSafeEqual` for webhook HMAC — prevents timing side-channel |
| ~~🟡 Medium~~ | **Webhook Validation** | ✅ Implemented | Zod schema validates Activator payload — prevents log injection and type confusion |
| ~~🟡 Medium~~ | **Error Sanitization** | ✅ Implemented | Upstream Fabric IQ error bodies never forwarded to clients in production |
| ~~🟡 Medium~~ | **Env Consolidation** | ✅ Implemented | `REQUIRED_ENV_KEYS` exported from `types/index.ts` — single source of truth |
| 🟡 Medium | **Monitoring** | ⏳ Pending | Add Application Insights SDK + Winston structured logging |
| 🟡 Medium | **IaC (Bicep/Terraform)** | ⏳ Pending | Codify Azure resources (RG, App Service, SWA, MI, roles) — currently CLI-only |
| 🟡 Medium | **Secret Rotation** | ⏳ Pending | Store `SKYNAV_WEBHOOK_SECRET` in Key Vault; define rotation strategy |
| 🟡 Medium | **Rollback Strategy** | ⏳ Pending | Define blue-green or slot-swap deployment; NuGet multi-version plan |
| 🟢 Low | **CI/CD** | ⏳ Pending | Add GitHub Actions: build → test → lint → package |
| 🟢 Low | **E2E Tests** | ⏳ Pending | Add Playwright E2E tests for the 4 demo scenarios |
| 🟢 Low | **Cost Estimation** | ⏳ Pending | Azure pricing estimate for P2v3 App Service + Standard SWA + Eventhouse |

---

## 🔧 Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| Fabric says "workload not found" | NuGet not uploaded or workload not enabled | Upload `.nupkg` in Admin Portal → Workload Publishing, then enable in Tenant Settings |
| NuGet upload: "SchemaVersion attribute not found" | Item XML uses wrong root element | Root must be `<ItemManifestConfiguration SchemaVersion="2.0.0">`, not `<ItemDefinition>` |
| NuGet upload: "WorkloadManifest element not declared" | Workload XML uses wrong root element | Root must be `<WorkloadManifestConfiguration SchemaVersion="2.0.0">`, not `<WorkloadManifest>` |
| NuGet upload: "version not recognized" | Product.json has wrong version format | `"version"` must be `"1.100"` (Fabric schema version), not `"1.0.0"` (semver) |
| NuGet upload: "certification missing" | Product.json `supportLink` incomplete | Add `"certification": {"url": "..."}` to `productDetail.supportLink` |
| Iframe stuck on Fabric "F" loading spinner | Frontend missing `bootstrap()` entry point | `main.tsx` must call `bootstrap()` from `@ms-fabric/workload-client` — without it the iframe handshake never completes |
| Iframe shows blank/white page | React crash on undefined state | Ensure all `useCoAgent` state arrays use `?? []` fallback — CopilotKit may return `{}` before sync |
| Map shows no balloons | KQL Eventhouse not reachable or wrong env vars | Check `SKYNAV_EVENTHOUSE_CLUSTER_URL` and database name; verify Managed Identity has Viewer role |
| Ontology/Telemetry 404 in Fabric | API calls use relative paths going to SWA | Frontend must use `VITE_API_URL` prefix for all `/api/...` calls (see `lib/api-config.ts`) |
| Agent responses are empty | MCP servers not spawning | Run `npm run build` in `src/mcp-servers/`; check that `src/mcp.json` paths resolve to `.js` files |
| "401 Unauthorized" on API calls | JWT auth active, no token sent | Set `NODE_ENV=development` on App Service to skip auth during testing, or pass Fabric bearer token |
| Agent returns "token acquisition failed" | Managed Identity cannot reach Azure OpenAI | Verify `Cognitive Services User` role assigned to App Service MI on the Azure OpenAI resource |
| CORS blocked | Production CORS is restricted | Add your domain to the allowlist in `Backend/src/index.ts` |
| Backend crash: ENOENT AGENTS.md | Zip missing AGENTS.md | Include `Copy-Item ..\..\AGENTS.md "$staging\AGENTS.md"` in deploy script |
| Webhook returns 401 | Wrong HMAC secret | Verify `SKYNAV_WEBHOOK_SECRET` matches Fabric Activator config |
| Ontology tab is empty / 401 | Fabric IQ API unreachable or MI lacks workspace role | Check `SKYNAV_ONTOLOGY_API_URL` and `SKYNAV_ONTOLOGY_NAME`; verify Managed Identity is **Member** of the Fabric workspace (see [Grant Fabric Workspace Access](#grant-fabric-workspace-access-ontology--iq-api)) |

### NuGet Package Structure (Critical)

The `.nupkg` must have exactly this structure at root:

```
BE/
  WorkloadManifest.xml          ← <WorkloadManifestConfiguration SchemaVersion="2.0.0">
  SkyNavDashboardItem.xml       ← <ItemManifestConfiguration SchemaVersion="2.0.0">
FE/
  Product.json                  ← "version": "1.100" (NOT semver)
  SkyNavDashboardItem.json      ← "version": "1.100"
  assets/
    icon.png                    ← Only .jpeg/.jpg/.png (NO .svg)
    slide-1.png
    slide-2.png
    slide-3.png
    slide-4.png
    slide-5.png
```

Verify after `nuget pack`:
```powershell
Expand-Archive Org.SkyNavAgent.1.0.0.nupkg -DestinationPath check -Force
Get-ChildItem check -Recurse -Name | Where-Object { $_ -notmatch '_rels|package|\[|Content_Types|\.nuspec' }
Get-ChildItem check\FE\assets | Select-Object Name, Length
Get-Content check\FE\Product.json | Select-String 'slideMedia|source'
Remove-Item check -Recurse -Force
```

Additional validation rules that caused real upload issues during packaging:

- Each file in `FE\assets\` must be **<= 1572864 bytes (1.5 MB)**.
- Only `.png`, `.jpg`, `.jpeg` are allowed in `FE\assets\` — remove `.svg`.
- If `productDetail.slideMedia` contains a video, Fabric expects an **embed URL** such as:
  - `https://www.youtube.com/embed/<video-id>`
  - not `https://youtu.be/<video-id>`

---

## 📝 License

MIT License — See [LICENSE](../../LICENSE) file.

---

## 📧 Contact

- Author: [@fredgis](https://github.com/fredgis)
- Issues: [GitHub Issues](https://github.com/fredgis/SkyNav/issues)
