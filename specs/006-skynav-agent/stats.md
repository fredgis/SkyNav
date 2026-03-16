# SkyNav Agent — Project Statistics

> Branch `006-SkyNav-Agent` | 2026-03-16 | Total dev time: **~5h30m**

## Code

| Layer | Files | Lines | % |
|-------|-------|-------|---|
| Frontend (React + Leaflet + CopilotKit) | 58 | 5,027 | 34% |
| Specs & Documentation | 13 | 4,634 | 31% |
| Backend (Express + CopilotRuntime) | 17 | 2,100 | 15% |
| MCP Servers (3 servers, 15 tools) | 30 | 1,629 | 11% |
| Build & Deploy scripts | 1 | 660 | 5% |
| Shared (types.ts + ttl-cache.ts) | 2 | 208 | 1% |
| Other (Manifest, config, .env.example) | 7 | 143 | 1% |
| **Total** | **128** | **~14,400** | |

## Agent Execution Log

| Phase | Duration | Agents | Model | What |
|-------|----------|--------|-------|------|
| **Planning** | 55 min | 1 (orchestrator) | Opus 4.6 | Plan iterations, spec analysis, 3 repo studies |
| **Phase 0 — Scaffold** | 6 min | 1 (orchestrator) | Opus 4.6 | 24 files: dirs, package.json, tsconfig, types, manifest |
| **Phases 1-3 — Build** | **14 min** | **6 parallel** | Sonnet 4.5 | 93 files, 9,256 lines (see breakdown below) |
| **Code Review #1** | 6 min | 1 code-review | Sonnet 4.5 | 6 issues found → fixed |
| **Phase 5 — Docs** | 7 min | 1 general-purpose | Sonnet 4.5 | spec.md, tasks.md, 5 contracts |
| **Architecture** | 41 min | 1 (orchestrator) | Opus 4.6 | 7 Mermaid diagrams + color harmonization |
| **Adversarial Review** | 18 min | **3 parallel** | Haiku 4.5 | Advocate/Skeptic/Architect → 22 issues |
| **Optimization** | **24 min** | **4 parallel** | Sonnet 4.5 | 22 fixes, 26 files, +762/-431 lines |
| **Hardening** | ~5 min | **2 parallel** | Sonnet 4.5 | jose JWKS, rate limit, health check |
| **Deep Review** | ~10 min | **3 parallel** | Haiku 4.5 | Advocate/Skeptic/Architect → 12 issues |
| **Deep Review Fixes** | ~15 min | 1 orchestrator + 1 mcp | Opus 4.6 + Sonnet 4.5 | 12 fixes, 10 files, +1056/-43 lines |
| **Doc Updates** | ~10 min | 1 (orchestrator) | Opus 4.6 | Sync all .md after deep review fixes |
| **Deployment Automation** | ~30 min | 1 (orchestrator) | Opus 4.6 | deploy-skynav.ps1 (660 lines), deployment_via_pshell.md |
| **Polish & Assets** | ~20 min | 1 (orchestrator) | Opus 4.6 | balloon icon, .env.example, README fixes, cleanup |
| **Build Fixes** | ~30 min | 2 parallel + 1 mcp | Haiku 4.5 | Fix 186+57 TS errors across 3 packages |
| **Compliance Audit** | ~10 min | 1 explore | Haiku 4.5 | Fabric Extensibility Toolkit 10-point audit |
| **Azure OpenAI Config** | ~10 min | 1 (orchestrator) | Opus 4.6 | Managed Identity keyless auth, env vars, deploy script |
| **CopilotRuntime Migration** | ~20 min | 1 mcp | Haiku 4.5 | Remove Copilot SDK, -460 lines, 4 deps removed |

### Phases 1-3 Agent Breakdown (6 parallel, 14 min)

| Agent | Type | Scope |
|-------|------|-------|
| 1 | reactjs | FleetMap, BalloonIcon (4 SVG), BalloonMarker, FlightPath, BalloonDetail, StatusBar, MapToolbar |
| 2 | reactjs | WeatherToolbar, WindLayer (canvas), RadarOverlay, TemperatureHeatmap, CloudCoverOverlay, WeatherLegend |
| 3 | reactjs | OntologyViewer, OntologyGraph (d3-force), OntologyDetail, OntologyRelationshipViz, OntologySearch |
| 4 | mcp | skynav-data (7 tools + KqlExecutor), skynav-ontology (5 tools + FabricIqClient), skynav-wind (3 tools) |
| 5 | general-purpose | CopilotRuntime route, AgentSidebar, GenerativeUI, AppWithCopilot, hooks |
| 6 | general-purpose | Express server, routes, fabric-auth, useFabricContext |

## Estimated Premium Request Usage

| Model | Role | Estimated Turns | Cost Weight |
|-------|------|-----------------|-------------|
| **Claude Opus 4.6** | Orchestrator (me) | ~62 | 1× per turn |
| **Claude Sonnet 4.5** | Builder agents (6 phases) | ~60 | 0.2× per turn |
| **Claude Haiku 4.5** | Reviewers, fixers, migration | ~100 | 0.05× per turn |
| **Total estimated** | | **~220 turns** | **~77 premium eq.** |

> ⚠️ Estimations basées sur le comptage des turns — pas d'accès à l'API de billing.

## Totals

| Metric | Value |
|--------|-------|
| Commits | 44 |
| Files | 128 |
| Lines (git insertions) | ~14,400 |
| Agent invocations | 28 |
| Max parallel agents | 6 |
| Models | Opus 4.6 (orchestrator), Sonnet 4.5 (builders), Haiku 4.5 (reviewers) |
| Optimization fixes | 22 |
| Hardening fixes | 4 (jose JWKS, rate limit, deep health, ontology auth) |
| Deep review fixes | 12 (NODE_ENV, audience, timing-safe, trust proxy, Zod webhook, etc.) |
| Security layers | 8 (JWKS JWT, CORS, KQL sanitizer, webhook HMAC+timingSafe, rate limit, scoped dedup, Zod validation, error sanitization) |
| Refactors | 1 major (Copilot SDK → CopilotRuntime: -460 lines, -4 deps) |
