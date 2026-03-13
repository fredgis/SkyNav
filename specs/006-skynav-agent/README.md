# SkyNav Agent — Deployment & Testing Guide

> **Branch**: `006-SkyNav-Agent` | **Domain**: `skynav.fredgis.com`  
> **Workload type**: FERemote (Frontend on Static Web App, Backend on App Service)

---

## Prerequisites

### Required Software

| Tool | Version | Purpose |
|------|---------|---------|
| **Node.js** | ≥ 18.x LTS | Runtime for Frontend, Backend, MCP servers |
| **npm** | ≥ 9.x | Package manager (comes with Node.js) |
| **TypeScript** | ≥ 5.4 | Installed per-package via devDependencies |
| **Azure CLI** | ≥ 2.60 | `az login`, resource creation, deployment |
| **NuGet CLI** | ≥ 6.x | Packaging workload for Fabric Admin Portal |
| **Git** | ≥ 2.40 | Version control |
| **PowerShell** | ≥ 7.x | Build/deploy scripts |

### Required Azure Resources

| Resource | Purpose | How to get it |
|----------|---------|---------------|
| **Entra ID App Registration** | JWT auth for Fabric iframe | Azure Portal → Entra ID → App registrations |
| **Azure Static Web App** | Host Frontend at `skynav.fredgis.com` | Created by `deploy.ps1` |
| **Azure App Service** (Linux, Node 18) | Host Backend API | Created by `deploy.ps1` |
| **DNS CNAME** | `skynav.fredgis.com` → Static Web App | Your DNS provider |

### Required Fabric Resources (PROVIDED — not created by this workload)

| Resource | Description | Env Var |
|----------|-------------|---------|
| **KQL Eventhouse** | Contains `balloon_telemetry`, `weather_observations`, `flight_alerts` tables | `SKYNAV_EVENTHOUSE_CLUSTER_URL`, `SKYNAV_EVENTHOUSE_DATABASE` |
| **Fabric IQ Ontology** | 6 entities: Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow | `SKYNAV_ONTOLOGY_API_URL`, `SKYNAV_ONTOLOGY_NAME` |

---

## Quick Start (Local Development)

### 1. Clone and checkout

```bash
git clone https://github.com/fredgis/SkyNav.git
cd SkyNav
git checkout 006-SkyNav-Agent
```

### 2. Configure environment

```bash
cp src/.env.example src/.env
```

Edit `src/.env` with your values:

```bash
# External data sources (provided by Fabric workspace)
SKYNAV_EVENTHOUSE_CLUSTER_URL=https://your-eventhouse.westeurope.kusto.data.microsoft.com
SKYNAV_EVENTHOUSE_DATABASE=skynav_telemetry
SKYNAV_ONTOLOGY_API_URL=https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/iq
SKYNAV_ONTOLOGY_NAME=SkyNav_Fleet_Ontology

# Entra ID
SKYNAV_AAD_CLIENT_ID=your-aad-app-client-id
SKYNAV_AAD_TENANT_ID=your-aad-tenant-id
SKYNAV_AAD_CLIENT_SECRET=your-aad-client-secret

# Webhook security
SKYNAV_WEBHOOK_SECRET=your-hmac-secret

# Deployment
SKYNAV_DOMAIN=skynav.fredgis.com
PORT=5002
```

### 3. Install dependencies (3 packages)

```bash
# Frontend
cd src/Workload/Frontend && npm install && cd ../../..

# Backend
cd src/Workload/Backend && npm install && cd ../../..

# MCP Servers
cd src/mcp-servers && npm install && cd ..
```

### 4. Start development servers

Open 2 terminals:

**Terminal 1 — Backend (port 5002)**
```bash
cd src/Workload/Backend
npm run dev
```

**Terminal 2 — Frontend (port 60006)**
```bash
cd src/Workload/Frontend
npm run dev
```

The Vite dev server proxies `/api/*` to `http://localhost:5002` automatically.

### 5. Open in browser

```
http://localhost:60006
```

> **Note**: Without a Fabric workspace, the iframe context won't be available. The map and agent will work, but `useFabricContext` will return defaults. For full Fabric integration, deploy to Azure and register as a workload.

---

## Build

### Type-check all packages

```bash
# Frontend
cd src/Workload/Frontend && npm run typecheck

# Backend
cd src/Workload/Backend && npm run typecheck

# MCP Servers
cd src/mcp-servers && npm run typecheck
```

### Build for production

```bash
# Frontend (Vite → dist/)
cd src/Workload/Frontend && npm run build

# Backend (tsc → dist/)
cd src/Workload/Backend && npm run build

# MCP Servers (tsc → dist/)
cd src/mcp-servers && npm run build
```

### Build NuGet package (for Fabric Admin Portal)

```powershell
.\build\scripts\build-nuget.ps1 -Version "1.0.0"
```

Output: `build/output/Org.SkyNavAgent.1.0.0.nupkg`

---

## Testing

### Run all tests

```bash
# Frontend (Vitest + React Testing Library + jsdom)
cd src/Workload/Frontend && npm test

# Backend (Vitest + supertest)
cd src/Workload/Backend && npm test

# MCP Servers (Vitest + MSW)
cd src/mcp-servers && npm test
```

### Watch mode (during development)

```bash
cd src/Workload/Frontend && npm run test:watch
cd src/Workload/Backend && npm run test:watch
cd src/mcp-servers && npm run test:watch
```

### Coverage thresholds

| Package | Statements | Branches | Functions | Lines |
|---------|-----------|----------|-----------|-------|
| Frontend | 80% | 80% | 80% | 80% |
| Backend | v8 default | v8 default | v8 default | v8 default |
| MCP Servers | v8 default | v8 default | v8 default | v8 default |

### Test stack

| Layer | Framework | Env | Mocking |
|-------|-----------|-----|---------|
| **Frontend** | Vitest + React Testing Library | jsdom | MSW for HTTP, mocked Leaflet/d3 |
| **Backend** | Vitest + supertest | node | MSW for external APIs |
| **MCP Servers** | Vitest | node | MSW for Open-Meteo, NOAA, Nominatim, KQL |

### What to test

| Component | Test type | What to verify |
|-----------|-----------|----------------|
| FleetMap | Integration | Balloon markers render, click opens BalloonDetail |
| BalloonIcon | Unit | 4 SVG variants (airborne/grounded/alert/descending) |
| WeatherToolbar | Integration | Toggle layers, legend updates |
| OntologyGraph | Integration | d3-force nodes render, click opens detail |
| GenerativeUI | Integration | 4 card types render, button handlers fire |
| AgentSidebar | Integration | Messages render, suggestions appear |
| useTelemetry | Unit | WebSocket reconnect with exponential backoff |
| useFleetState | Unit | State updates, no stale closures |
| Backend routes | Integration | Auth middleware rejects invalid JWT |
| KQL sanitizer | Unit | Rejects injection attempts, allows valid IDs |
| MCP tools | Unit | Each tool returns correct structure for known inputs |
| MCP tools | Error | Invalid inputs return typed error responses |

### Lint

```bash
cd src/Workload/Frontend && npm run lint
cd src/Workload/Backend && npm run lint
cd src/mcp-servers && npm run lint
```

---

## Deployment to Azure

### Automated (recommended)

```powershell
.\build\scripts\deploy.ps1 `
    -ResourceGroup "rg-skynav-agent" `
    -Location "westeurope" `
    -StaticWebAppName "skynav-agent-frontend" `
    -AppServiceName "skynav-agent-backend" `
    -AppServicePlan "plan-skynav-agent" `
    -CustomDomain "skynav.fredgis.com"
```

This script:
1. Creates Resource Group
2. Creates Azure Static Web App → deploys Frontend
3. Creates App Service Plan + App Service → deploys Backend
4. Configures custom domain `skynav.fredgis.com`
5. Sets environment variables on App Service

### Manual steps after deployment

1. **DNS**: Add CNAME record `skynav.fredgis.com` → `<staticwebapp>.azurestaticapps.net`
2. **Entra ID**: Update redirect URIs to include `https://skynav.fredgis.com`
3. **App Service secrets**: Set `SKYNAV_AAD_CLIENT_SECRET` and `SKYNAV_WEBHOOK_SECRET` in Azure Portal (not in deploy script for security)
4. **Fabric Activator**: Configure webhook URL to `https://<backend>.azurewebsites.net/api/webhook/activator` with the HMAC secret

---

## Register as Fabric Workload

### 1. Upload NuGet package

1. Build: `.\build\scripts\build-nuget.ps1 -Version "1.0.0"`
2. Go to **Fabric Admin Portal** → **Workloads** → **Upload**
3. Upload `build/output/Org.SkyNavAgent.1.0.0.nupkg`

### 2. Configure workload

In Fabric Admin Portal:
- **Frontend URL**: `https://skynav.fredgis.com`
- **Backend URL**: `https://skynav-agent-backend.azurewebsites.net`
- **AAD App**: your Entra ID App Registration client ID
- **Permissions**: Eventhouse read, Fabric IQ read

### 3. Verify in Fabric

1. Open a Fabric workspace
2. Click **+ New** → **SkyNav Fleet Manager** should appear
3. The workload iframe loads `https://skynav.fredgis.com`
4. Map should display balloons from KQL Eventhouse
5. Agent sidebar should respond to queries

---

## Environment Variables Reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SKYNAV_EVENTHOUSE_CLUSTER_URL` | ✅ | — | KQL Eventhouse cluster endpoint |
| `SKYNAV_EVENTHOUSE_DATABASE` | ✅ | — | KQL database name |
| `SKYNAV_ONTOLOGY_API_URL` | ✅ | — | Fabric IQ REST API endpoint |
| `SKYNAV_ONTOLOGY_NAME` | ✅ | — | Ontology name in Fabric IQ |
| `SKYNAV_AAD_CLIENT_ID` | ✅ | — | Entra ID app client ID |
| `SKYNAV_AAD_TENANT_ID` | ✅ | — | Entra ID tenant ID |
| `SKYNAV_AAD_CLIENT_SECRET` | ✅ | — | Entra ID app secret (Backend only) |
| `SKYNAV_WEBHOOK_SECRET` | ✅ | — | HMAC secret for Fabric Activator webhook |
| `SKYNAV_DOMAIN` | ✅ | — | Custom domain (`skynav.fredgis.com`) |
| `PORT` | ❌ | `5002` | Backend Express port |

---

## MCP Server Architecture

4 MCP servers are spawned by the `CopilotSDKAgent` as stdio child processes. Configuration in `src/mcp.json`:

| Server | Transport | Tools | External dependency |
|--------|-----------|-------|---------------------|
| **skynav-data** | stdio | 7 | KQL Eventhouse (Azure Identity auth) |
| **skynav-ontology** | stdio | 5 | Fabric IQ REST API (bearer token) |
| **skynav-wind** | stdio | 3 | Open-Meteo pressure-level API (public) |
| **open-meteo** | stdio (npx) | 5 | Open-Meteo weather/geocoding API (public) |

To test a single MCP server in isolation:

```bash
cd src/mcp-servers
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node skynav-wind/index.js
```

---

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| `ENOENT` on MCP server start | Wrong CWD for `mcp.json` paths | Run Backend from project root, or check `import.meta.url` resolution |
| KQL queries return empty | Wrong cluster URL or database | Verify `SKYNAV_EVENTHOUSE_CLUSTER_URL` and `SKYNAV_EVENTHOUSE_DATABASE` |
| Map shows no balloons | State bridge not connected | Check that `App.tsx` uses `useFleetState()`, not `useTelemetry()` alone |
| Agent responses are empty | MCP servers not spawning | Check `src/mcp.json` paths resolve to built `.js` files (run `npm run build` in mcp-servers first) |
| JWT validation fails | Missing or wrong AAD config | Verify `SKYNAV_AAD_CLIENT_ID` and `SKYNAV_AAD_TENANT_ID` |
| CORS blocked | Production CORS is restricted | Add your domain to the CORS allowlist in `Backend/src/index.ts` |
| Webhook returns 401 | Wrong HMAC secret | Verify `SKYNAV_WEBHOOK_SECRET` matches Fabric Activator config |
| OntologyGraph is slow | Too many entities | Expected — d3-force simulation runs 300 ticks, batched via `requestAnimationFrame` |

---

## File Structure

```
src/
├── .env.example                    # Environment variable template
├── mcp.json                        # MCP server configuration
├── AGENTS.md                       # Agent system instructions
├── shared/
│   ├── types.ts                    # Canonical BalloonTelemetry + all interfaces
│   └── ttl-cache.ts                # Bounded TTL cache utility
├── mcp-servers/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── skynav-data/                # 7 KQL tools + kql-executor + kql-sanitizer
│   ├── skynav-ontology/            # 5 Fabric IQ tools + fabric-iq-client
│   └── skynav-wind/                # 3 Open-Meteo wind tools
└── Workload/
    ├── Frontend/
    │   ├── package.json
    │   ├── vite.config.ts          # Dev on :60006, proxy /api → :5002
    │   ├── tsconfig.json
    │   └── src/
    │       ├── App.tsx             # Main layout (map + agent + ontology tabs)
    │       ├── components/         # FleetMap, BalloonIcon, Weather*, Ontology*, Agent*
    │       ├── hooks/              # useTelemetry, useFleetState, useChatSuggestions, useFabricContext
    │       └── lib/                # Shared utilities
    ├── Backend/
    │   ├── package.json
    │   ├── tsconfig.json           # ESM (NodeNext)
    │   └── src/
    │       ├── index.ts            # Express server with auth middleware
    │       ├── agents/             # copilot-sdk-agent.ts (AG-UI bridge)
    │       ├── routes/             # copilotkit, telemetry, webhook, ontology
    │       └── middleware/         # fabric-auth, webhook-auth, session-registry
    └── Manifest/
        ├── Product.json            # Workload metadata
        └── *.xml                   # Item definitions
```

---

## Next Steps

- [ ] `npm install` in all 3 packages
- [ ] `npm run build` — fix any compilation errors
- [ ] `npm test` — run test suites, fix failures
- [ ] Replace JWT decode in `fabric-auth.ts` with `jose` JWKS validation
- [ ] Add E2E tests for the 4 demo scenarios
- [ ] Configure CI/CD pipeline (GitHub Actions)
- [ ] Deploy to Azure and register in Fabric Admin Portal
