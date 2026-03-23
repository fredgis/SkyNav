# 005 - MCP Server

This README is the installation guide for feature `005-mcp-server`.

There are two relevant code layouts on `main`:

- `src\mcp-server\` - the original single MCP server described by feature 005
- `src\mcp-servers\` - the newer split-server layout used by later SkyNav agent work

If you are reproducing feature 005 itself, start with `src\mcp-server\`.

## Option A - Install the original single MCP server

Source path:

- `src\mcp-server\package.json`
- `src\mcp-server\src\`
- `src\mcp-server\test\`

### Prerequisites

- Node.js 20+
- npm

### Install

```powershell
Set-Location .\src\mcp-server
npm install
npm run build
```

### Run

```powershell
npm start
```

### Test

```powershell
npm test
npm run test:watch
npm run test:coverage
```

### Environment variables

Optional variables used by the original feature:

```powershell
$env:SKYNAV_FAA_API_KEY = "<faa-api-key>"
$env:SKYNAV_USER_AGENT = "SkyNav/1.0 (skynav-mcp)"
```

## Option B - Install the current split MCP servers

Source path:

- `src\mcp-servers\package.json`
- `src\mcp-servers\skynav-data\`
- `src\mcp-servers\skynav-ontology\`
- `src\mcp-servers\skynav-wind\`

### Install

```powershell
Set-Location .\src\mcp-servers
npm install
npm run build
npm run typecheck
```

### Test

```powershell
npm test
```

### Run individual servers

```powershell
node .\dist\skynav-data\index.js
node .\dist\skynav-ontology\index.js
node .\dist\skynav-wind\index.js
```

### Environment variables for the split layout

```powershell
$env:SKYNAV_EVENTHOUSE_CLUSTER_URL = "<adx-or-eventhouse-cluster-url>"
$env:SKYNAV_EVENTHOUSE_DATABASE = "<eventhouse-database-name>"
$env:SKYNAV_ONTOLOGY_API_URL = "<fabric-ontology-item-url>"
$env:SKYNAV_ONTOLOGY_NAME = "<ontology-name>"
```

The wind server uses public weather APIs and does not require credentials.

## Which path should you choose?

- Use `src\mcp-server\` if you want the original feature 005 scope
- Use `src\mcp-servers\` if you want the current modular MCP setup used by the SkyNav agent work

## Related documents

- `quickstart.md` for the original feature 005 bootstrap flow
- `plan.md` for the feature design
- `src\mcp-servers\README.md` for the current multi-server architecture
