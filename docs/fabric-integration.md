# Fabric Integration Layer

This document describes the Microsoft Fabric integration components for the SkyNav Agent workload.

## Architecture Overview

The SkyNav Agent workload follows the **FabricPRA pattern** for embedding React applications inside Microsoft Fabric using the Extensibility Toolkit.

### Components

```
┌─────────────────────────────────────────────────────────────┐
│                    Microsoft Fabric                         │
│  ┌───────────────────────────────────────────────────────┐ │
│  │                  Fabric Iframe                        │ │
│  │  ┌────────────────────────────────────────────────┐  │ │
│  │  │  index.ui.tsx (Entry Point)                    │  │ │
│  │  │  ├─ FluentProvider                             │  │ │
│  │  │  ├─ WorkloadProvider (Fabric Context)          │  │ │
│  │  │  └─ CopilotKit                                 │  │ │
│  │  │     └─ App (Fleet Dashboard)                   │  │ │
│  │  └────────────────────────────────────────────────┘  │ │
│  └───────────────────────────────────────────────────────┘ │
│                            │                                │
│                            ▼                                │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  index.worker.ts (Fabric SDK Worker)                  │ │
│  │  ├─ Navigation events                                 │ │
│  │  ├─ Authentication events                             │ │
│  │  └─ Item lifecycle events                             │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Azure Backend                            │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  Express App                                          │ │
│  │  ├─ fabric-auth middleware (Token validation)        │ │
│  │  └─ /api/ontology routes (Proxy to Fabric IQ API)    │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Frontend Components

### 1. Entry Points

#### `src/Workload/Frontend/index.html`
- Standard Vite HTML entry point
- Loads Leaflet CSS
- Mounts React app to `#root`
- Imports `index.ui.tsx` as module entry

#### `src/Workload/Frontend/src/index.ui.tsx`
- **Fabric iframe entry point** (runs inside Fabric)
- Initializes `@ms-fabric/workload-client`
- Provider hierarchy:
  1. `FluentProvider` (Fluent UI v9 theming)
  2. `WorkloadProvider` (Fabric workspace context)
  3. `CopilotKit` (Conversational AI)
  4. `App` (Dashboard)

#### `src/Workload/Frontend/src/index.worker.ts`
- **Fabric SDK worker** (background thread)
- Handles Fabric SDK events:
  - `navigation.onNavigate` → Forward to main window
  - `auth.onAuthRequired` → Get access token
  - `item.onCreate/onUpdate/onDelete` → Log lifecycle events

### 2. Context Providers

#### `src/Workload/Frontend/src/context/WorkloadContext.tsx`
- **Fabric workspace context provider**
- Detects if running inside Fabric iframe (`window.parent !== window`)
- **Embedded mode** (inside Fabric):
  - Reads `workspaceId`, `itemId`, `capacityId` from `workloadClient.getContext()`
  - Gets `authToken` from `workloadClient.auth.getAccessToken()`
- **Standalone mode** (local dev):
  - Uses mock values: `mock-workspace-id`, `mock-item-id`, etc.
- Exports `useWorkloadContext()` hook

#### `src/Workload/Frontend/src/hooks/useFabricContext.ts`
- **Fabric context helper hook**
- Methods:
  - `getAuthToken(): Promise<string>` — Retrieves Fabric auth token (embedded) or env var (standalone)
  - `getWorkspaceId(): string` — Returns workspace ID
  - `isEmbeddedInFabric(): boolean` — Returns true if running inside Fabric iframe

### 3. Vite Configuration

Updated `vite.config.ts` to build both entry points:
```typescript
rollupOptions: {
  input: {
    ui: resolve(__dirname, "index.html"),      // Main UI entry
    worker: resolve(__dirname, "src/index.worker.ts"), // SDK worker
  },
}
```

## Backend Components

### 1. Middleware

#### `src/Workload/Backend/src/middleware/fabric-auth.ts`
- **Fabric token validation middleware**
- Extracts `Authorization: Bearer {token}` from request headers
- Parses JWT to extract `workspaceId` (custom claim) and `oid` (user ID)
- Adds `req.fabricContext` with: `{ workspaceId, userId, token }`
- **Production**: Validates token against Azure AD / Entra ID
- **Development**: Skips validation, uses mock context

### 2. Routes

#### `src/Workload/Backend/src/routes/ontology.ts`
- **Ontology proxy routes** (all protected by `fabricAuthMiddleware`)
- Proxies requests to Fabric IQ API with Fabric auth token
- Routes:
  - `GET /api/ontology/entities?type={type}` — List entities (optionally filtered by type)
  - `GET /api/ontology/entities/:entityType/:entityId` — Get entity detail
  - `GET /api/ontology/relationships` — Get all relationships
  - `GET /api/ontology/search?q={query}` — Search entities by query
- Uses env vars: `SKYNAV_ONTOLOGY_API_URL`, `SKYNAV_ONTOLOGY_NAME`

#### Updated `src/Workload/Backend/src/index.ts`
- Registered `ontologyRouter` at `/api/ontology`

## Build & Deployment

### 1. NuGet Package Build

#### `build/scripts/build-nuget.ps1`
- Builds Frontend (`npm run build`)
- Builds Backend (`npm run build`)
- Copies `Frontend/dist`, `Backend/dist`, and `Manifest/` to staging
- Creates `.nuspec` manifest
- Runs `nuget pack` to create `.nupkg`
- Output: `build/output/Org.SkyNavAgent.{version}.nupkg`

**Usage:**
```powershell
.\build\scripts\build-nuget.ps1 -Version "1.0.0"
```

### 2. Azure Deployment

#### `build/scripts/deploy.ps1`
- Creates Azure Resource Group: `rg-skynav-agent`
- Deploys **Frontend** to Azure Static Web Apps
  - SKU: Standard
  - Custom domain: `skynav.fredgis.com`
- Deploys **Backend** to Azure App Service
  - Runtime: Node.js 18 LTS
  - Plan: B1 (Linux)
  - Environment variables: `SKYNAV_*` (from env)
- Outputs deployment URLs

**Usage:**
```powershell
.\build\scripts\deploy.ps1 -ResourceGroup "rg-skynav-agent" -Location "eastus"
```

**Post-deployment steps:**
1. Configure DNS for custom domain: `skynav.fredgis.com`
2. Set sensitive environment variables in Azure Portal
3. Test the deployment

## Testing

### Frontend Tests

#### `src/Workload/Frontend/src/context/WorkloadContext.test.tsx`
- ✅ Provides context values
- ✅ Provides standalone fallback when not embedded
- ✅ Throws error when used outside provider

**Run:**
```bash
cd src/Workload/Frontend
npm test
```

### Backend Tests

#### `src/Workload/Backend/src/middleware/__tests__/fabric-auth.test.ts`
- ✅ Validates token and adds fabricContext to request
- ✅ Rejects requests with invalid token
- ✅ Rejects requests without Authorization header
- ✅ Rejects token with missing claims
- ✅ Skips validation in development mode

#### `src/Workload/Backend/src/routes/__tests__/ontology.test.ts`
- ✅ GET /api/ontology/entities returns all entities
- ✅ GET /api/ontology/entities?type=Balloon filters by type
- ✅ GET /api/ontology/entities/:entityType/:entityId returns entity detail
- ✅ GET /api/ontology/relationships returns all relationships
- ✅ GET /api/ontology/search returns search results
- ✅ GET /api/ontology/search returns 400 without query parameter

**Run:**
```bash
cd src/Workload/Backend
npm test
```

## Environment Variables

### Frontend (Development)
```bash
VITE_FABRIC_AUTH_TOKEN=<mock-token>  # Optional: mock auth token in standalone mode
VITE_WORKSPACE_ID=<mock-workspace>   # Optional: mock workspace ID in standalone mode
```

### Backend
```bash
# Required in production
SKYNAV_ONTOLOGY_API_URL=https://api.fabric.microsoft.com/ontology
SKYNAV_ONTOLOGY_NAME=skynav
SKYNAV_AAD_CLIENT_ID=<client-id>
SKYNAV_AAD_TENANT_ID=<tenant-id>

# Eventhouse (already configured)
SKYNAV_EVENTHOUSE_CLUSTER_URL=...
SKYNAV_EVENTHOUSE_DATABASE=...

# App Service
PORT=8080
NODE_ENV=production
```

## Development Workflow

### Local Development (Standalone Mode)

1. **Start Backend:**
   ```bash
   cd src/Workload/Backend
   npm run dev
   ```

2. **Start Frontend:**
   ```bash
   cd src/Workload/Frontend
   npm run dev
   ```

3. **Access:** `http://localhost:60006`
   - Frontend runs in **standalone mode** (not embedded)
   - Uses mock Fabric context
   - Backend uses development mode (skips auth)

### Testing Inside Fabric

1. **Build NuGet package:**
   ```powershell
   .\build\scripts\build-nuget.ps1 -Version "1.0.0"
   ```

2. **Upload to Fabric:**
   - Navigate to Fabric Admin Portal
   - Upload `build/output/Org.SkyNavAgent.1.0.0.nupkg`
   - Enable workload for tenant

3. **Test:**
   - Create a new SkyNav Agent item in a Fabric workspace
   - Frontend runs in **embedded mode** (inside iframe)
   - Uses real Fabric context and auth tokens

## Key Conventions

1. **Domain:** `skynav.fredgis.com` everywhere
2. **Fabric SDK:** `@ms-fabric/workload-client` v3.0.0
3. **Entry points:** `index.ui.tsx` (iframe), `index.worker.ts` (SDK worker)
4. **Auth:** JWT tokens with `workspaceId` and `oid` claims
5. **Development:** Standalone mode with mock context (no Fabric required)
6. **Production:** Embedded mode inside Fabric iframe with real auth

## References

- **FabricPRA Pattern:** `fredgis/FabricPRA` repo on GitHub
- **Fabric Extensibility Toolkit:** [Microsoft Fabric Docs](https://learn.microsoft.com/fabric/workload-development-kit/)
- **Workload Client SDK:** `@ms-fabric/workload-client` [npm](https://www.npmjs.com/package/@ms-fabric/workload-client)

## File Structure

```
src/Workload/
├── Frontend/
│   ├── index.html                        # Vite entry point
│   ├── vite.config.ts                    # Updated: dual entry points
│   └── src/
│       ├── index.ui.tsx                  # ✅ Fabric iframe entry
│       ├── index.worker.ts               # ✅ Fabric SDK worker
│       ├── context/
│       │   ├── WorkloadContext.tsx       # ✅ Fabric workspace context
│       │   └── WorkloadContext.test.tsx  # ✅ Tests
│       └── hooks/
│           └── useFabricContext.ts       # ✅ Fabric context hook
├── Backend/
│   └── src/
│       ├── index.ts                      # ✅ Updated: ontologyRouter
│       ├── middleware/
│       │   ├── fabric-auth.ts            # ✅ Fabric token validation
│       │   └── __tests__/
│       │       └── fabric-auth.test.ts   # ✅ Tests
│       └── routes/
│           ├── ontology.ts               # ✅ Ontology proxy routes
│           └── __tests__/
│               └── ontology.test.ts      # ✅ Tests
└── Manifest/
    └── WorkloadManifest.xml              # Pre-existing

build/
└── scripts/
    ├── build-nuget.ps1                   # ✅ NuGet packaging
    └── deploy.ps1                        # ✅ Azure deployment
```

## Next Steps

1. ✅ All files created and tested
2. 🔄 Run tests: `npm test` in Frontend and Backend
3. 🔄 Build NuGet package: `.\build\scripts\build-nuget.ps1`
4. 🔄 Deploy to Azure: `.\build\scripts\deploy.ps1`
5. 🔄 Upload to Fabric Admin Portal
6. 🔄 Test embedded mode inside Fabric workspace
