# AG-UI Bridge + CopilotKit Agent Sidebar — Complete Implementation Guide

## 📂 File Structure

```
src/
├── AGENTS.md                                    # SkyNav agent persona & capabilities
├── mcp.json                                     # 4 MCP servers configuration
├── Workload/
│   ├── Frontend/
│   │   └── src/
│   │       ├── lib/
│   │       │   ├── copilot-sdk-agent.ts         ✅ AG-UI bridge (AbstractAgent)
│   │       │   └── copilot-sdk-agent.test.ts    ✅ Tests
│   │       ├── components/
│   │       │   ├── AgentSidebar.tsx             ✅ CopilotSidebar wrapper
│   │       │   ├── AgentSidebar.test.tsx        ✅ Tests
│   │       │   ├── GenerativeUI.tsx             ✅ 4 rich cards + actions
│   │       │   └── GenerativeUI.test.tsx        ✅ Tests
│   │       ├── hooks/
│   │       │   ├── useFleetState.ts             ✅ useCoAgent<SkyNavAgentState>
│   │       │   └── useChatSuggestions.ts        ✅ Context-aware suggestions
│   │       ├── AppWithCopilot.tsx               ✅ CopilotKit provider wrapper
│   │       └── index.ui.tsx                     ✅ Updated entry point
│   └── Backend/
│       └── src/
│           └── routes/
│               ├── copilotkit.ts                ✅ SSE endpoint
│               └── __tests__/
│                   └── copilotkit.test.ts       ✅ Tests
```

## 🏗️ Architecture

### 1. AG-UI Bridge (`copilot-sdk-agent.ts`)

**Purpose:** Translate between Copilot SDK and AG-UI protocol

```typescript
CopilotKit React
    ↓ (HTTP POST /api/copilotkit)
Backend SSE Endpoint
    ↓ (creates agent instance)
CopilotSDKAgent.run(input)
    ↓ (spawns Copilot CLI)
CopilotClient.createSession({ mcpServers, systemMessage })
    ↓ (streams SDK events)
Event Translation Layer
    ↓ (emits AG-UI events)
SSE Stream → CopilotKit
```

**Key Features:**
- Extends `AbstractAgent` from `@ag-ui/client`
- Module-level singleton `CopilotClient` (shared across requests)
- Loads MCP servers from `src/mcp.json` (4 servers × ~5 tools each = 20 total tools)
- System prompt from `src/AGENTS.md`
- Zero custom tools in SDK config
- Event mapping:
  ```
  assistant.message_delta → TEXT_MESSAGE_CONTENT
  tool.execution_start    → TOOL_CALL_START + TOOL_CALL_ARGS
  tool.execution_complete → TOOL_CALL_END + STATE_DELTA
  session.idle            → TEXT_MESSAGE_END + RUN_FINISHED
  session.error           → RUN_ERROR
  ```

### 2. Backend SSE Endpoint (`copilotkit.ts`)

**Endpoint:** `POST /api/copilotkit`

**Request Body:**
```json
{
  "message": "Where are our balloons?",
  "threadId": "thread-123",        // optional
  "state": { /* SkyNavAgentState */ }  // optional
}
```

**Response:**
```
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive

data: {"type":"RUN_STARTED","runId":"...","threadId":"...","timestamp":1234567890}

data: {"type":"TEXT_MESSAGE_START","messageId":"...","role":"assistant","timestamp":1234567890}

data: {"type":"TEXT_MESSAGE_CONTENT","messageId":"...","delta":"Our fleet currently has..."}

data: {"type":"TOOL_CALL_START","toolCallId":"...","toolCallName":"get_fleet_status"}

data: {"type":"TOOL_CALL_ARGS","toolCallId":"...","delta":"{}"}

data: {"type":"TOOL_CALL_END","toolCallId":"..."}

data: {"type":"STATE_DELTA","delta":[{"op":"replace","path":"/fleetData","value":[...]}]}

data: {"type":"TEXT_MESSAGE_END","messageId":"..."}

data: {"type":"RUN_FINISHED","runId":"...","threadId":"..."}
```

**Error Handling:**
- 400 for missing/invalid message
- 500 for server errors
- RUN_ERROR events for agent errors

### 3. Frontend Integration

#### AppWithCopilot.tsx
Wraps the main App with CopilotKit provider:
```tsx
<FluentProvider theme={webLightTheme}>
  <CopilotKit runtimeUrl="/api/copilotkit">
    <CopilotIntegration>  {/* calls useGenerativeUI() and useChatSuggestions() */}
      <70% Main App> + <30% AgentSidebar>
    </CopilotIntegration>
  </CopilotKit>
</FluentProvider>
```

#### AgentSidebar.tsx
```tsx
<CopilotSidebar
  labels={{
    title: "SkyNav Agent 🎈",
    initial: "Welcome to SkyNav!..."
  }}
  defaultOpen={true}
  clickOutsideToClose={false}
/>
```

#### useFleetState.ts — Bidirectional State Sync
```typescript
const { state, setState } = useCoAgent<SkyNavAgentState>({
  name: "skynav_agent",
  initialState: { selectedBalloonId, fleetData, ... }
});

// Agent → Map
// STATE_DELTA sets selectedBalloonId → map zooms to balloon

// Map → Agent
// User clicks balloon → selectBalloon(id) → agent sees selection
```

#### GenerativeUI.tsx — Rich Cards in Chat

| Action | Card | Triggered By |
|--------|------|--------------|
| `render_balloon_info` | BalloonInfoCard | `get_balloon_detail` result |
| `render_flight_plan` | FlightPlanCard | `plan_flight` result |
| `render_alert` | AlertCard | Alert detection |
| `render_scoring_table` | ScoringTable | Historical analysis |

**Example BalloonInfoCard:**
```tsx
┌─────────────────────────────────┐
│ B-001              [CRUISING]   │  ← colored badge
├─────────────────────────────────┤
│ Altitude: 1200m   Speed: 15 km/h│
│ Propane:   75%    Temp:  25.5°C │
├─────────────────────────────────┤
│ Pilot: Jean Dupont | Pax: 4     │
├─────────────────────────────────┤
│     [ Show on Map ]              │  ← calls selectBalloon()
└─────────────────────────────────┘
```

#### useChatSuggestions.ts — Context-Aware Follow-ups

```typescript
useEffect(() => {
  if (state.selectedBalloonId) {
    setSuggestions([
      "Show weather for B-001",
      "Show flight history for B-001"
    ]);
  } else if (state.activeAlerts.length > 0) {
    setSuggestions([
      "Recommend landing site",
      "Check wind at lower altitude"
    ]);
  } else {
    setSuggestions([
      "Where are our balloons?",
      "Plan a flight for tomorrow"
    ]);
  }
}, [state]);
```

## 🧪 Test Coverage

| File | Tests | Coverage |
|------|-------|----------|
| `copilot-sdk-agent.test.ts` | RUN_STARTED/FINISHED, skip suggestions, extract message, clone | Event sequence |
| `AgentSidebar.test.tsx` | Renders CopilotSidebar | Component mount |
| `GenerativeUI.test.tsx` | BalloonInfoCard, FlightPlanCard, AlertCard, ScoringTable | Card rendering |
| `copilotkit.test.ts` | SSE streaming, error handling, missing message | Backend endpoint |

**Run Tests:**
```bash
# Frontend
cd src/Workload/Frontend
npm test

# Backend
cd src/Workload/Backend
npm test
```

## 🔧 Configuration

### Environment Variables

**Backend:**
```bash
# Eventhouse (required for skynav-data MCP)
SKYNAV_EVENTHOUSE_CLUSTER_URL=https://...
SKYNAV_EVENTHOUSE_DATABASE=skynav_db

# Fabric IQ (required for skynav-ontology MCP)
SKYNAV_ONTOLOGY_API_URL=https://...
SKYNAV_ONTOLOGY_NAME=skynav_ontology

# Copilot SDK (optional)
COPILOT_MODEL=gpt-4o-mini  # default if not set
```

**Frontend:**
```bash
# Optional override
VITE_COPILOT_RUNTIME_URL=/api/copilotkit
```

### MCP Servers (`src/mcp.json`)

```json
{
  "mcpServers": {
    "skynav-data": {
      "command": "node",
      "args": ["src/mcp-servers/skynav-data/index.js"],
      "env": { "SKYNAV_EVENTHOUSE_CLUSTER_URL": "...", ... }
    },
    "skynav-ontology": { ... },
    "skynav-wind": { ... },
    "open-meteo": {
      "command": "npx",
      "args": ["-y", "@open-meteo/mcp-server"]
    }
  }
}
```

## 📦 Dependencies

**⚠️ MUST BE INSTALLED BEFORE RUNNING**

### Frontend (`src/Workload/Frontend/package.json`)
```bash
npm install @ag-ui/client@^1.0.0 @ag-ui/core@^1.0.0 @github/copilot-sdk@^1.0.0 rxjs@^7.8.0
```

### Backend (`src/Workload/Backend/package.json`)
```bash
npm install @ag-ui/client@^1.0.0 @ag-ui/core@^1.0.0 @github/copilot-sdk@^1.0.0 rxjs@^7.8.0
```

**Why backend needs these?**
- `copilotkit.ts` imports `CopilotSDKAgent` from `../../../Frontend/src/lib/copilot-sdk-agent`
- Backend and frontend share the same agent code

## 🚀 Running the Application

### Development Mode

**Terminal 1 — Backend:**
```bash
cd src/Workload/Backend
npm install  # includes @ag-ui/*, @github/copilot-sdk, rxjs
npm run dev
# → http://localhost:3001
```

**Terminal 2 — Frontend:**
```bash
cd src/Workload/Frontend
npm install  # includes @ag-ui/*, @github/copilot-sdk, rxjs
npm run dev
# → http://localhost:5173
```

### Test the Integration

1. Open browser to `http://localhost:5173`
2. You should see:
   - 70% main app with map on the left
   - 30% CopilotSidebar on the right
3. In the sidebar, type: **"Where are our balloons?"**
4. Expected response:
   - Agent calls `get_fleet_status` via skynav-data MCP
   - Streams text response with balloon positions
   - STATE_DELTA updates `fleetData`
   - Map markers appear
5. Follow-up: **"Show weather for B-001"**
   - Agent calls `get_balloon_detail` → sets `selectedBalloonId`
   - Map pans to balloon
   - Agent calls `get_weather` via open-meteo MCP
   - Renders BalloonInfoCard in chat

## 🎯 User Scenarios

### Scenario 1: Fleet Status
**User:** "Where are our balloons?"
- `get_fleet_status` → STATE_DELTA updates fleetData
- Map renders markers
- Suggestions: "Show weather for B-001" / "Show flight history"

### Scenario 2: Balloon Details
**User:** "Show me B-001"
- `get_balloon_detail` → STATE_DELTA sets selectedBalloonId, mapCenter, mapZoom
- Map pans to balloon
- `render_balloon_info` → BalloonInfoCard in chat
- "Show on Map" button available

### Scenario 3: Flight Planning
**User:** "Plan a flight for tomorrow morning from Amboise"
- `plan_flight` → flyability score, wind summary, pilot assignment
- `render_flight_plan` → FlightPlanCard with circular gauge
- "Accept Plan" / "Modify" buttons
- Suggestions: "Check restricted zones" / "Show pilot certifications"

### Scenario 4: Alert Response
**User:** "What alerts do we have?"
- `get_active_alerts` → STATE_DELTA updates activeAlerts
- `render_alert` → AlertCard (red for CRITICAL, amber for WARNING)
- "Show on Map" → selects balloon
- "Recommend Action" → triggers landing site recommendation
- Suggestions: "Recommend landing site for B-002" / "Check wind at lower altitude"

## 🔍 Troubleshooting

### "Module not found: @ag-ui/client"
→ Run `npm install` with dependencies (see Dependencies section)

### SSE endpoint returns 501
→ Old placeholder code still active. Ensure `copilotkit.ts` has been updated.

### Agent doesn't see MCP tools
→ Check `src/mcp.json` paths, ensure MCP servers are executable

### STATE_DELTA not updating map
→ Verify `useFleetState()` is called in a component inside `<CopilotKit>`

### TypeScript errors in copilot-sdk-agent.ts
→ Ensure `@github/copilot-sdk` types are installed

### Backend can't import CopilotSDKAgent
→ Verify relative path: `../../../Frontend/src/lib/copilot-sdk-agent`

## 📚 Reference Implementation

Based on: **fredgis/foot-agui-sample**
- File: `src/lib/copilot-sdk-agent.ts`
- Pattern: AbstractAgent + CopilotClient + event translation
- Key learnings:
  - Singleton CopilotClient to avoid spawning multiple CLI processes
  - Process message deduplication with `_processedMessages` Set
  - Skip suggestion requests (`startsWith("Suggest what...")`)
  - STATE_DELTA for UI state updates
  - Tool result parsing for state changes

## ✅ Implementation Checklist

- [x] AG-UI bridge (`copilot-sdk-agent.ts`)
- [x] Backend SSE endpoint (`copilotkit.ts`)
- [x] AgentSidebar component
- [x] GenerativeUI cards (4 types)
- [x] useFleetState hook (bidirectional sync)
- [x] useChatSuggestions hook
- [x] AppWithCopilot wrapper
- [x] All tests (4 test files)
- [ ] Install dependencies (`@ag-ui/*`, `@github/copilot-sdk`, `rxjs`)
- [ ] Run `npm install` in Frontend and Backend
- [ ] Set environment variables
- [ ] Test with "Where are our balloons?"

## 🎉 Success Criteria

When fully working, you should be able to:
1. ✅ Type "Where are our balloons?" → see fleet on map
2. ✅ Click balloon on map → agent sees selection
3. ✅ Agent calls MCP tools → see TOOL_CALL_* events in DevTools
4. ✅ Agent returns flight plan → see FlightPlanCard in chat
5. ✅ Click "Show on Map" button → map pans to balloon
6. ✅ Context-aware suggestions update based on state

---

**Status:** 🚀 Implementation complete. Dependencies must be installed before running.

**Next Steps:** Add dependencies → `npm install` → set env vars → `npm run dev` → test!
