# 🎈 SkyNav — Feature Breakdown with Dedicated Squads

## Principle

```mermaid
graph LR
    AF["🔨 Agent Forge<br/>SHARED Config<br/>.github/ identical<br/>in each feature"]

    subgraph SPECS["📋 Spec-Kit — 1 spec per feature"]
        SP1["specs/001<br/>IoT Simulator"]
        SP2["specs/002<br/>Eventhouse + KQL"]
        SP3["specs/003<br/>Activator Rules"]
        SP4["specs/004<br/>Ontology IQ"]
        SP5["specs/005<br/>MCP Server"]
        SP6["specs/006<br/>SkyNav Agent"]
        SP7["specs/007<br/>Workload UI"]
    end

    subgraph SQUADS["👥 1 Squad per Feature"]
        SQ1["Squad Simulator<br/>🐍 2 agents"]
        SQ2["Squad RTI<br/>⚡ 3 agents"]
        SQ3["Squad Ontology<br/>🧠 2 agents"]
        SQ4["Squad MCP<br/>🔌 2 agents"]
        SQ5["Squad Agent<br/>🤖 3 agents"]
    end

    AF --> SP1
    AF --> SP2
    AF --> SP3
    AF --> SP4
    AF --> SP5
    AF --> SP6
    AF --> SP7

    SP1 --> SQ1
    SP2 --> SQ2
    SP3 --> SQ2
    SP4 --> SQ3
    SP5 --> SQ4
    SP6 --> SQ5
    SP7 --> SQ5
```

---

## Breakdown into 5 Feature Squads

The 7 specs are grouped into **5 squads** by affinity:

| Squad | Features | Repo/Workspace | People | Deliverable |
|---|---|---|---|---|
| **Squad Simulator** | 001-iot-simulator | `skynav-simulator/` | 1 person | Python script that pushes realistic telemetry |
| **Squad RTI** | 002-eventhouse-kql + 003-activator-rules | `skynav-rti/` | 1-2 people | Eventhouse + Event Stream + Activator + Dashboard |
| **Squad Ontology** | 004-ontology-model | `skynav-ontology/` | 1 person | 6 Fabric IQ entities + reference data |
| **Squad MCP** | 005-mcp-server | `skynav-mcp/` | 1 person | TypeScript MCP Server with 8 tools |
| **Squad Agent** | 006-skynav-agent + 007-workload-fabric | `skynav-agent/` | 1-2 people | CopilotKit Agent + Fabric Workload |

---

## Dependencies between Squads

```mermaid
graph LR
    SIM["🐍 Squad Simulator<br/>skynav-simulator/"]
    RTI["⚡ Squad RTI<br/>skynav-rti/"]
    ONT["🧠 Squad Ontology<br/>skynav-ontology/"]
    MCP["🔌 Squad MCP<br/>skynav-mcp/"]
    AGT["🤖 Squad Agent<br/>skynav-agent/"]
    DEMO["🎬 Integration<br/>Final Demo"]

    SIM -->|"JSON schema<br/>shared from D0"| RTI
    RTI -->|"KQL endpoint<br/>ready"| AGT
    ONT -->|"IQ entities<br/>ready"| AGT
    MCP -->|"MCP tools<br/>ready"| AGT
    SIM --> DEMO
    RTI --> DEMO
    ONT --> DEMO
    MCP --> DEMO
    AGT --> DEMO
```

**Key point:** The first 4 Squads can work **in parallel from the start**. Only Squad Agent needs the outputs from the others. But it can be unblocked with **contracts (contracts/)** defined by Spec-Kit from day 1.

### Interface Contracts (defined before the Squads start)

| Contract | Producer | Consumer | Defined in |
|---|---|---|---|
| **Telemetry JSON Schema** | Squad Simulator | Squad RTI | `specs/001/contracts/telemetry-schema.contract.md` |
| **KQL Endpoint + response format** | Squad RTI | Squad Agent | `specs/002/contracts/kql-api.contract.md` |
| **Ontology entities + IQ API** | Squad Ontology | Squad Agent | `specs/004/contracts/ontology-entities.contract.md` |
| **MCP Tool schemas** | Squad MCP | Squad Agent | `specs/005/contracts/mcp-tools.contract.md` |
| **Activator webhook format** | Squad RTI | Squad Agent | `specs/003/contracts/activator-webhook.contract.md` |

→ **Squad Agent can code against the contracts** (mocks) while the other Squads implement the real services.

---

## Structure of each Feature Squad

Each Squad is an autonomous workspace with its own files:

```
skynav-simulator/                    ← Feature repo/workspace
├── .github/                         ← Agent Forge (copied from shared config)
│   ├── agents/
│   │   └── iot-simulator.agent.md   ← Only agent relevant to this feature
│   ├── instructions/
│   │   └── python.instructions.md
│   └── skills/
│       └── balloon-domain/SKILL.md
│
├── .specify/                        ← Spec-Kit
│   └── memory/constitution.md       ← Shared constitution
│
├── specs/
│   └── 001-iot-simulator/
│       ├── spec.md
│       ├── plan.md
│       ├── tasks.md
│       └── contracts/
│           └── telemetry-schema.contract.md
│
├── .squad/                          ← Squad DEDICATED to this feature
│   ├── team.md
│   ├── routing.md
│   ├── agents/
│   │   ├── sirocco/charter.md       ← Python Dev / simulator
│   │   ├── brise/charter.md         ← Tester / QA
│   │   └── scribe/charter.md        ← Logger
│   ├── skills/
│   │   └── spec-kit/SKILL.md
│   └── decisions/
│
└── src/                             ← Feature code
    ├── simulator.py
    ├── config.py
    └── tests/
```

---

## Composition of each Squad

### 🐍 Squad Simulator (skynav-simulator/)

| Agent | Role | Specialty |
|---|---|---|
| **Sirocco** | Python Dev | GPS trajectories, wind physics model, Event Hubs SDK |
| **Brise** | QA | Unit tests, scenarios (normal flight, strong wind, emergency) |
| **Scribe** | Logger | Decisions, feedback |

```mermaid
graph LR
    SPEC["📋 spec.md<br/>Simulate N balloons<br/>Realistic trajectories"]
    SIR["🐍 Sirocco<br/>Implements simulator.py<br/>Physics model"]
    BRI["💨 Brise<br/>Unit tests<br/>3 scenarios"]
    OUT["✅ Deliverable<br/>Python script<br/>Configurable settings"]

    SPEC --> SIR
    SPEC --> BRI
    SIR --> BRI
    BRI --> OUT
```

### ⚡ Squad RTI (skynav-rti/)

| Agent | Role | Specialty |
|---|---|---|
| **Stratus** | Data Engineer | KQL, Eventhouse, Event Stream, update policies |
| **Foudre** | Activator | Reflex rules, conditions, Teams/webhook actions |
| **Grêle** | QA | KQL tests, latency benchmarks |
| **Scribe** | Logger | Decisions, feedback |

```mermaid
graph LR
    SPEC["📋 spec.md<br/>3 KQL tables<br/>5 Activator rules"]
    STR["⚡ Stratus<br/>Tables + queries<br/>Event Stream mapping"]
    FOU["🔔 Foudre<br/>5 Activator rules<br/>Teams + webhook"]
    GRE["📏 Grêle<br/>Latency benchmarks<br/>KQL tests"]
    OUT["✅ Deliverable<br/>Eventhouse configured<br/>Activator operational"]

    SPEC --> STR
    SPEC --> FOU
    STR --> GRE
    FOU --> GRE
    GRE --> OUT
```

### 🧠 Squad Ontology (skynav-ontology/)

| Agent | Role | Specialty |
|---|---|---|
| **Cirrus** | Ontology Engineer | Fabric IQ, entities, relations, reference data |
| **Brume** | QA | Multi-hop queries, edge cases, data validation |
| **Scribe** | Logger | Decisions, feedback |

```mermaid
graph LR
    SPEC["📋 spec.md<br/>6 entities<br/>N:N relations"]
    CIR["🧠 Cirrus<br/>Models in Fabric IQ<br/>Loads Loire data"]
    BRU["🔍 Brume<br/>Multi-hop queries<br/>Geospatial edge cases"]
    OUT["✅ Deliverable<br/>Complete ontology<br/>Data loaded"]

    SPEC --> CIR
    SPEC --> BRU
    CIR --> BRU
    BRU --> OUT
```

### 🔌 Squad MCP (skynav-mcp/)

| Agent | Role | Specialty |
|---|---|---|
| **Nimbus** | TypeScript Dev | MCP SDK, API integration, error handling |
| **Averse** | QA | Per-tool tests, mocks, latency, retry |
| **Scribe** | Logger | Decisions, feedback |

```mermaid
graph LR
    SPEC["📋 spec.md<br/>8 MCP tools<br/>API contracts"]
    NIM["🔌 Nimbus<br/>8 TypeScript tools<br/>MCP SDK"]
    AVE["🧪 Averse<br/>Per-tool tests<br/>Mocks + retry"]
    OUT["✅ Deliverable<br/>MCP Server<br/>npm package"]

    SPEC --> NIM
    SPEC --> AVE
    NIM --> AVE
    AVE --> OUT
```

### 🤖 Squad Agent (skynav-agent/)

| Agent | Role | Specialty |
|---|---|---|
| **Zephyr** | Lead / Architect | Agent orchestration, connecting all components |
| **Cumulus** | Frontend | CopilotKit UI, React, Leaflet map |
| **Tornade** | Agent Dev | LangChain/SK, tool calling, system prompts |
| **Mistral** | QA | 4 demo scenarios, end-to-end tests |
| **Scribe** | Logger | Decisions, feedback |

```mermaid
graph LR
    SPEC["📋 spec.md<br/>4 scenarios<br/>Fabric Workload"]
    ZEP["🌪️ Zephyr<br/>Architecture<br/>Decisions"]
    CUM["☁️ Cumulus<br/>CopilotKit UI<br/>Map + dashboard"]
    TOR["🤖 Tornade<br/>LangChain Agent<br/>Tool calling"]
    MIS["💨 Mistral<br/>4 demo scenarios<br/>E2E tests"]
    OUT["✅ Deliverable<br/>Fabric Workload<br/>Operational agent"]

    SPEC --> ZEP
    ZEP --> CUM
    ZEP --> TOR
    CUM --> MIS
    TOR --> MIS
    MIS --> OUT
```

---

## Parallelized Timeline

```mermaid
graph LR
    subgraph DAY0["Day 0 — Common Setup"]
        A0["Agent Forge<br/>forge init"]
        S0["Spec-Kit<br/>Write 7 specs<br/>+ interface contracts"]
        SQ0["Create 5 Squads<br/>Charters + routing"]
    end

    subgraph DAY1["Day 1 — Parallel Dev"]
        F1["🐍 Squad Simulator<br/>Python Script"]
        F2["⚡ Squad RTI<br/>Eventhouse + Activator"]
        F3["🧠 Squad Ontology<br/>6 Fabric IQ entities"]
        F4["🔌 Squad MCP<br/>8 TS tools"]
        F5["🤖 Squad Agent<br/>Code against mocks<br/>(contracts)"]
    end

    subgraph DAY2["Day 2 — Integration + Demo"]
        INT["🔗 Integration<br/>Connect the real<br/>services"]
        BENCH["📏 Benchmarks"]
        DEMO["🎬 Demo<br/>4 live scenarios"]
        FB["🐛 Feedback<br/>Filled template"]
    end

    A0 --> S0
    S0 --> SQ0
    SQ0 --> F1
    SQ0 --> F2
    SQ0 --> F3
    SQ0 --> F4
    SQ0 --> F5
    F1 --> INT
    F2 --> INT
    F3 --> INT
    F4 --> INT
    F5 --> INT
    INT --> BENCH
    INT --> DEMO
    DEMO --> FB
```

**The secret: Spec-Kit contracts unlock all the parallelism.** Squad Agent codes against mocks from day 1, while the 4 other Squads implement the real services. Day 2 we connect everything.

---

## Concrete Commands

### Day 0 — Setup

```bash
# 1. Agent Forge — shared config
cd skynav-shared/
forge init --mode create --description "SkyNav hot air balloon fleet management..."

# 2. Copy .github/ into each feature workspace
for dir in skynav-simulator skynav-rti skynav-ontology skynav-mcp skynav-agent; do
    cp -r skynav-shared/.github/ $dir/.github/
done

# 3. Spec-Kit — write the specs (in the main repo)
cd skynav-shared/
# Use Copilot agents to write each spec
# /speckit.specify for each feature
# /speckit.plan for each feature
# /speckit.tasks for each feature

# 4. Distribute specs into feature workspaces
cp -r specs/001-iot-simulator/ skynav-simulator/specs/
cp -r specs/002-eventhouse-kql/ skynav-rti/specs/
cp -r specs/003-activator-rules/ skynav-rti/specs/
cp -r specs/004-ontology-model/ skynav-ontology/specs/
cp -r specs/005-mcp-server/ skynav-mcp/specs/
cp -r specs/006-skynav-agent/ skynav-agent/specs/
cp -r specs/007-workload-fabric/ skynav-agent/specs/
```

### Day 1 — Each Squad works in its workspace

```bash
# Squad Simulator
cd skynav-simulator/
# Copilot uses .github/ (Agent Forge) + specs/ (Spec-Kit) + .squad/ (Squad)
# → "Hey Sirocco, implement T001-T015 from tasks.md"

# Squad RTI
cd skynav-rti/
# → "Hey Stratus, create the 3 KQL tables"
# → "Hey Foudre, configure the 5 Activator rules"

# etc. for each Squad
```

### Day 2 — Integration

```bash
# In skynav-agent/: replace mocks with real services
# Connect the real Eventhouse, the real Fabric IQ, the real MCP server
# Run the 4 demo scenarios
# Execute the benchmarks
# Fill in the feedback template
```
