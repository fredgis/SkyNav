# SkyNav Agent — Adversarial Code Review & Optimization Plan

> **Branch**: `006-SkyNav-Agent` | **Review date**: 2026-03-13 | **Fixes applied**: 2026-03-13  
> **Scope**: 93 files, ~9300 lines | **Status**: ✅ All 22 fixes applied (26 files changed, +762/-431 lines)  
> **Reviewers**: 3-agent adversarial panel (Advocate / Skeptic / Architect)

---

## Executive Summary

The codebase demonstrates **strong architectural vision** — a well-decomposed Microsoft Fabric workload with 3 MCP servers, an AG-UI bridge, Leaflet+d3 visualization, and CopilotKit integration. The adversarial review surfaced **3 Critical**, **6 High**, and **8 Medium/Low** issues.

### Verdict: ✅ All 22 issues resolved — ready for build & test validation

> 4 parallel agents executed the optimization plan in a single pass.
> Commit: `26 files changed, 762 insertions(+), 431 deletions(-)`

### Post-Hardening Deep Review (Phase 8)

A second 3-agent adversarial deep review was run after production hardening (jose JWKS, rate limiting). Found **12 additional issues** (1 Critical, 1 High, 6 Medium, 4 Low) — all resolved in commit `4ab98c2`:
- **Critical**: NODE_ENV bypass (`!== "production"` → `=== "development"`)
- **High**: Audience claim skipped when `SKYNAV_AAD_CLIENT_ID` unset
- **Medium**: Double middleware, missing trust proxy, timing-unsafe webhook, env fragmentation, missing health tests, webhook validation
- **Low**: Error sanitization, health leaks, hardcoded version, JWKS cache docs

---

## Findings by Priority

### 🔴 CRITICAL (3) — ✅ All resolved

| # | Issue | Location | Impact | Resolution |
|---|-------|----------|--------|------------|
| C1 | **KqlExecutor uses wrong SDK method** | `kql-executor.ts:10` | `withAadApplicationCredentialAuthentication(url, credential)` expects `(url, appId, appKey, tenantId)`. Passing `DefaultAzureCredential` → runtime crash. | ✅ Changed to `withTokenCredential(url, credential)` |
| C2 | **Telemetry schema schism** | `types.ts:14-29` vs `get-fleet-status.ts:6-21` | Frontend expects `flight_phase`, `pilot_name`, `speed_kmh`, `propane_level_pct`, `passenger_count`, `heading_deg`. MCP returns different fields. | ✅ Unified in `src/shared/types.ts` (14 canonical fields) |
| C3 | **Dual state — agent data never reaches map** | `App.tsx:11` vs `useFleetState.ts:6` | Map stays permanently empty — `useTelemetry()` and `useCoAgent` disconnected. | ✅ `App.tsx` now reads from `useFleetState()` as primary |

### 🟠 HIGH (6) — ✅ All resolved

| # | Issue | Location | Impact | Resolution |
|---|-------|----------|--------|------------|
| H1 | **KQL injection** | `get-balloon-detail.ts`, `get-active-alerts.ts`, `get-flight-history.ts` | User-supplied `balloon_id` interpolated into KQL. | ✅ `kql-sanitizer.ts` with regex `/^[A-Z]-\d{1,5}$/` + `escapeKqlString` |
| H2 | **No auth on 3 routes** | `index.ts:17-19` | `/api/copilotkit`, `/api/telemetry/*`, `/api/webhook/activator` unauthenticated + CORS wildcard. | ✅ `fabricAuthMiddleware` on copilotkit+telemetry, `webhookAuthMiddleware` on webhook |
| H3 | **Backend imports Frontend source** | `copilotkit.ts:2` | `import "../../../Frontend/src/lib/copilot-sdk-agent"` crosses package boundary. Vite crashes on `fs`. | ✅ Moved to `Backend/src/agents/copilot-sdk-agent.ts` |
| H4 | **Stale closure in useFleetState** | `useFleetState.ts:33-75` | Dispatch functions spread `state` from render closure → rapid calls overwrite. | ✅ `useRef(state)` + `useCallback` pattern |
| H5 | **Global message dedup drops other users** | `copilot-sdk-agent.ts:83,150` | Module-level `_processedMessages` shared across ALL users. | ✅ Key changed to `${threadId}:${message}` |
| H6 | **`readFileSync`/`loadMCPServers` path fragility** | `copilot-sdk-agent.ts:31-34,44-48` | `process.cwd() + "src/AGENTS.md"` crashes if CWD wrong. Sync I/O per request. | ✅ `import.meta.url` for paths + MCP config cached at module level |

### 🟡 MEDIUM (5) — ✅ All resolved

| # | Issue | Location | Fix | Resolution |
|---|-------|----------|-----|------------|
| M1 | **OntologyGraph 300 re-renders per update** | `OntologyGraph.tsx:122` | `setNodes([...])` on every d3 tick. | ✅ `useRef` + `requestAnimationFrame` batch |
| M2 | **WindLayer stale particles after toggle** | `WindLayer.tsx:153-164` | Cleanup doesn't clear `particlesRef`. | ✅ `Float32Array` + proper cleanup |
| M3 | **Ontology proxy path traversal** | `ontology.ts:52-55` | `entityType`/`entityId` from params used in URL → SSRF risk. | ✅ entityType allowlist + entityId regex |
| M4 | **Unbounded caches ×2** | `fabric-iq-client.ts:11`, `ontology-api.ts:14` | TTL cache grows without limit. | ✅ `src/shared/ttl-cache.ts` with maxSize 200 |
| M5 | **Webhook is a dead end** | `webhook.ts:18` | Activator alerts received but dropped. | ✅ `session-registry.ts` + SSE broadcast |

### 🟢 LOW (3) — ✅ All resolved

| # | Issue | Location | Fix | Resolution |
|---|-------|----------|-----|------------|
| L1 | **Double FluentProvider** | `App.tsx:51` + `AppWithCopilot.tsx:40` | Remove inner provider. | ✅ Removed from `AgentSidebar.tsx` |
| L2 | **Ontology tab shows placeholder** | `App.tsx:99-106` | Wire up OntologyViewer component. | ✅ Wired into tab navigation |
| L3 | **GenerativeUI buttons are no-ops** | `GenerativeUI.tsx:147-176` | Buttons have no onClick handlers. | ✅ Wired to `setSelectedBalloon`, `setShowFlightPlan` |

---

## What Works Well (Advocate Assessment)

The review panel confirmed these as **solid design decisions**:

1. **AG-UI bridge pattern** — `CopilotSDKAgent` is a clean adapter between Copilot SDK and CopilotKit protocols. The Observable → SSE translation is well-implemented.

2. **3 MCP server separation** — Each server maps to a distinct auth domain (KQL/Fabric IQ/Public API). Failure isolation is correct. Tool registration follows the canonical `@modelcontextprotocol/sdk` pattern.

3. **Singleton CopilotClient with retry** — `getSharedClient()` correctly avoids process sprawl, and the `_clientPromise` reset on failure enables retry. Confirmed robust by Skeptic.

4. **SSE cleanup on disconnect** — `copilotkit.ts:66-69` properly unsubscribes, with a `completed` flag guard. Confirmed not breakable.

5. **WindLayer canvas particle animation** — Performance-oriented approach (canvas vs DOM). Proper `requestAnimationFrame` lifecycle. Correct cleanup.

6. **Honest security posture** — JWT gap is documented with exact remediation path (`jose` JWKS). Not silently skipped.

7. **Comprehensive type system** — `types.ts` with `readonly` fields, `as const`, and `FlightPhase` enum union. Well-structured interfaces.

---

## Optimization Plan

### Phase A — Critical Fixes (blocks everything)

```
A1. Fix KqlExecutor auth method
    File: src/mcp-servers/skynav-data/kql-executor.ts
    Change: withAadApplicationCredentialAuthentication → withTokenCredential
    
A2. Unify BalloonTelemetry schema  
    Create: src/shared/types.ts (canonical interface)
    Update: Frontend types.ts imports from shared
    Update: MCP get-fleet-status.ts imports from shared
    Decision needed: which fields are the truth? (KQL table schema is authoritative)
    
A3. Bridge state management
    Update: App.tsx to consume useFleetState() for balloons/selection/mapCenter
    Remove: useTelemetry() as primary data source (keep as fallback with backoff)
    Result: Agent STATE_DELTA → useCoAgent → App.tsx → FleetMap
```

### Phase B — Security Hardening

```
B1. KQL injection prevention
    Files: get-balloon-detail.ts, get-active-alerts.ts, get-flight-history.ts
    Add: Input sanitization regex or declare query_parameters
    
B2. Auth middleware on all routes
    File: index.ts
    Add: fabricAuthMiddleware to /api/copilotkit, /api/telemetry, /api/webhook
    Add: HMAC validation for webhook specifically
    
B3. Ontology proxy input validation
    File: ontology.ts
    Add: entityType allowlist, entityId alphanumeric check
    
B4. CORS restriction
    File: index.ts
    Change: cors() → cors({ origin: ["https://skynav.fredgis.com", "http://localhost:*"] })
```

### Phase C — Architecture Fixes

```
C1. Move copilot-sdk-agent.ts to Backend
    From: Frontend/src/lib/copilot-sdk-agent.ts
    To:   Backend/src/agents/copilot-sdk-agent.ts
    Update: copilotkit.ts import path
    Bonus: Eliminates Vite trying to bundle Node.js fs/path
    
C2. Fix readFileSync paths + cache MCP config
    Use: import.meta.url or __dirname for AGENTS.md path
    Cache: loadMCPServers() result at module level (read once)
    
C3. Fix message deduplication scope
    Change: _processedMessages key from message → `${threadId}:${message}`
    
C4. Extract initialState to shared constant
    From: 3 locations (agent, useFleetState, copilotkit route)
    To:   1 location in shared/types.ts
    
C5. Unify cache utility
    Create: src/shared/ttl-cache.ts (TTLCache<K,V> with maxSize)
    Replace: FabricIqClient cache, ontology-api cache, _processedMessages
```

### Phase D — Performance

```
D1. OntologyGraph — stop pumping d3 ticks through React state
    Use: useRef for node positions, requestAnimationFrame for batched SVG updates
    Expected gain: 300 setState calls → 1 per frame
    
D2. WindLayer — fix particle lifecycle
    Add: particlesRef.current = [] in cleanup
    Optional: spatial grid index for O(1) wind lookup (vs current O(n))
    
D3. Stale closure fix in useFleetState
    If useCoAgent supports callback: setState(prev => ({...prev, ...delta}))
    Else: useRef(state) pattern with sync
```

### Phase E — Completeness

```
E1. Implement telemetry REST endpoints (or wire through MCP)
E2. Connect ontology tab to OntologyViewer component
E3. Wire webhook dispatch to connected SSE sessions
E4. Add onClick handlers to GenerativeUI buttons
E5. Remove duplicate FluentProvider from App.tsx
E6. session.destroy() try-catch in copilot-sdk-agent.ts
E7. useTelemetry: exponential backoff on failure
```

---

## Execution Summary

| Phase | Agent | Scope | Status |
|-------|-------|-------|--------|
| A (Critical) | general-purpose | Schema unification + state bridge + KQL fix | ✅ Done |
| B (Security) | mcp | Auth + injection + CORS + proxy validation | ✅ Done |
| C (Architecture) | general-purpose | File moves + cache utility + dedup fix | ✅ Done |
| D (Performance) | reactjs | OntologyGraph + WindLayer + stale closure | ✅ Done |
| E (Completeness) | general-purpose + reactjs | Wiring remaining features | ✅ Done |

**Total: 4 parallel agents, single pass execution**

---

## Risk Matrix

```
                    LOW IMPACT          HIGH IMPACT
              ┌─────────────────┬─────────────────────┐
   LIKELY     │ L1 L2 L3        │ C1 C2 C3            │
   TO HIT     │ Double provider  │ Schema mismatch      │
              │ Placeholder tab  │ KQL crash            │
              │ No-op buttons    │ Empty map            │
              ├─────────────────┼─────────────────────┤
   UNLIKELY   │ M4 Unbounded    │ H1 KQL injection     │
   TO HIT     │    cache         │ H2 Unauth routes    │
              │ M1 Graph perf   │ M3 SSRF proxy        │
              └─────────────────┴─────────────────────┘
```
