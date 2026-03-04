# 🎈 SkyNav — Spec-Kit + Agent Forge + Squad Usage Plan

## The 3 Tools: Why and When

```mermaid
graph LR
    subgraph LAYER0["🔧 Layer 0 — AGENT FORGE<br/>Configures Copilot's brain"]
        AF1["forge init<br/>Scans the SkyNav<br/>project description"]
        AF2[".github/agents/<br/>Specialized Copilot agents<br/>KQL, IQ, Python, TS..."]
        AF3[".github/instructions/<br/>Auto-applied rules<br/>when editing .py, .kql, .ts"]
        AF4[".github/skills/<br/>Domain knowledge<br/>Fabric RTI, IQ, Hot Air Balloon"]
        AF5[".github/prompts/<br/>Slash commands<br/>/plan-flight, /check-fleet"]
        AF6[".vscode/mcp.json<br/>MCP servers config"]
    end

    AF1 --> AF2
    AF1 --> AF3
    AF1 --> AF4
    AF1 --> AF5
    AF1 --> AF6

    subgraph LAYER1["📋 Layer 1 — SPEC-KIT<br/>Defines WHAT to build"]
        SK1["constitution.md<br/>Non-negotiable principles<br/>TDD, quality, perf"]
        SK2["specs/001/spec.md<br/>Given/When/Then scenarios<br/>Acceptance criteria"]
        SK3["specs/001/plan.md<br/>Technical architecture<br/>Stack, dependencies"]
        SK4["specs/001/tasks.md<br/>Atomic tasks<br/>Testable, ordered"]
        SK5["specs/001/contracts/<br/>API contracts<br/>Inputs/outputs/errors"]
    end

    SK1 --> SK2
    SK2 --> SK3
    SK3 --> SK4
    SK3 --> SK5

    subgraph LAYER2["👥 Layer 2 — SQUAD<br/>Defines WHO does WHAT"]
        SQ1["team.md<br/>Team roster"]
        SQ2["routing.md<br/>Routing rules<br/>work type → agent"]
        SQ3["agents/*/charter.md<br/>Identity, scope,<br/>boundaries, voice"]
        SQ4["decisions/<br/>Audit trail<br/>Team decisions"]
        SQ5["skills/<br/>Shared patterns<br/>spec-kit, conventions"]
    end

    SQ1 --> SQ2
    SQ2 --> SQ3
    SQ3 --> SQ4
    SQ2 --> SQ5

    AF2 -->|"Copilot understands<br/>the project context"| SK2
    AF3 -->|"Rules applied<br/>to each file"| SQ3
    AF4 -->|"Domain knowledge<br/>available"| SK3
    SK4 -->|"Tasks to distribute"| SQ2
```

---

## Concrete Workflow for SkyNav

### Phase 0 — Agent Forge: Making Copilot Smart About SkyNav

**When:** The very first thing we do, before writing a single line.

**Command:**
```bash
cd repo-fabric-hackaton-plan
forge init --mode create --description "Hot air balloon fleet management platform called SkyNav. Tech stack: Python IoT telemetry simulator sending JSON to Azure Event Stream, TypeScript MCP server with 8 tools (OpenMeteo weather, NOAA wind profiles, NOTAM aviation zones, Nominatim geocoding, elevation API, sunrise-sunset, air quality, OSM POI search), KQL queries for Eventhouse (balloon_telemetry, weather_observations, flight_alerts tables), Microsoft Fabric IQ ontology with 6 entities (Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow) and N:N relations, React frontend with CopilotKit conversational agent, Fabric Extensibility Kit workload. Development approach: spec-driven with TDD, spec-kit methodology."
```

**What Agent Forge will generate:**

```
.github/
├── agents/
│   ├── iot-simulator.agent.md      ← Specialized Python agent, knows how to generate
│   │                                  realistic GPS trajectories
│   ├── kql-engineer.agent.md       ← Specialized KQL agent, knows Eventhouse syntax,
│   │                                  update policies, materialized views
│   ├── fabric-iq.agent.md          ← Specialized ontology agent, knows how to model
│   │                                  entities/relations in Fabric IQ
│   ├── mcp-developer.agent.md      ← Specialized MCP protocol agent, TypeScript,
│   │                                  knows how to create MCP tools
│   ├── copilotkit-dev.agent.md     ← Specialized CopilotKit agent, React,
│   │                                  conversational agent integration
│   └── fabric-workload.agent.md    ← Specialized Fabric Extensibility Kit agent
│
├── instructions/
│   ├── python.instructions.md      ← When you edit a .py file, these rules
│   │                                  are auto-applied (style, types, tests)
│   ├── typescript.instructions.md  ← Same for .ts
│   ├── kql.instructions.md         ← Same for .kql (query conventions)
│   └── react.instructions.md       ← Same for .tsx
│
├── skills/
│   ├── fabric-rti/SKILL.md         ← Everything Copilot needs to know about
│   │                                  Event Stream, Eventhouse, Activator
│   ├── fabric-iq/SKILL.md          ← Everything about Fabric IQ, ontologies, entities
│   ├── balloon-domain/SKILL.md     ← Hot air balloon domain vocabulary
│   │                                  (propane, envelope, BPL, NOTAM, CTR...)
│   └── mcp-protocol/SKILL.md       ← How MCP works, tool schemas
│
├── prompts/
│   ├── plan-flight.prompt.md       ← /plan-flight in Copilot Chat
│   ├── check-fleet.prompt.md       ← /check-fleet
│   └── debug-telemetry.prompt.md   ← /debug-telemetry
│
└── copilot-instructions.md         ← Global project instructions
```

**Why this is essential:**
After this, when Spec-Kit asks Copilot to write a KQL spec, Copilot *knows* what an Eventhouse is, the `summarize arg_max()` syntax, and the project conventions. Without Agent Forge, Copilot would be guessing.

---

### Phase 1 — Spec-Kit: Defining WHAT to Build

**When:** Right after Agent Forge. Before writing any code.

**Structure created:**
```
.specify/
├── memory/
│   └── constitution.md              ← SkyNav non-negotiable principles
│
└── templates/
    ├── spec-template.md
    ├── plan-template.md
    ├── tasks-template.md
    └── checklist-template.md

specs/
├── 001-iot-simulator/
│   ├── spec.md                      ← User stories + Given/When/Then
│   ├── plan.md                      ← Architecture: Python, Event Hubs SDK
│   ├── tasks.md                     ← 15-20 atomic TDD tasks
│   └── contracts/
│       └── simulator-config.contract.md  ← JSON schema, parameters
│
├── 002-eventhouse-kql/
│   ├── spec.md                      ← 3 tables, 5 queries, update policies
│   ├── plan.md                      ← KQL schema, ingestion mapping
│   ├── tasks.md                     ← Table creation, queries, tests tasks
│   └── contracts/
│       ├── balloon-telemetry.contract.md
│       └── flight-alerts.contract.md
│
├── 003-activator-rules/
│   ├── spec.md                      ← 5 rules, conditions, actions
│   ├── plan.md                      ← Eventhouse → Activator → Teams/Webhook integration
│   └── tasks.md
│
├── 004-ontology-model/
│   ├── spec.md                      ← 6 entities, relations, reference data
│   ├── plan.md                      ← Fabric IQ modeling
│   ├── tasks.md
│   └── contracts/
│       └── ontology-entities.contract.md  ← Schema for each entity
│
├── 005-mcp-server/
│   ├── spec.md                      ← 8 tools, inputs/outputs, errors
│   ├── plan.md                      ← TypeScript, MCP SDK, API sources
│   ├── tasks.md
│   └── contracts/
│       ├── weather.contract.md
│       ├── wind-profile.contract.md
│       ├── notam.contract.md
│       ├── geocode.contract.md
│       └── ...
│
├── 006-skynav-agent/
│   ├── spec.md                      ← 4 conversation scenarios
│   ├── plan.md                      ← LangChain/SK, tools orchestration
│   └── tasks.md
│
└── 007-workload-fabric/
    ├── spec.md                      ← CopilotKit UI, map, Fabric integration
    ├── plan.md                      ← Extensibility Kit, React, deployment
    └── tasks.md
```

**Spec-Kit Workflow:**
```mermaid
graph LR
    C["/speckit.clarify<br/>Clarify ambiguous<br/>requirements"]
    S["/speckit.specify<br/>Write spec.md<br/>Given/When/Then"]
    P["/speckit.plan<br/>Write plan.md<br/>Technical architecture"]
    T["/speckit.tasks<br/>Write tasks.md<br/>Atomic TDD tasks"]
    I["/speckit.implement<br/>Implement in TDD<br/>Red → Green → Refactor"]
    CH["/speckit.check<br/>Verify compliance<br/>against constitution"]

    C --> S
    S --> P
    P --> T
    T --> I
    I --> CH
```

**What Spec-Kit produces for each feature:**
1. **spec.md** — User scenarios (Given/When/Then), acceptance criteria
2. **plan.md** — Technical choices, dependencies, constraints (verified against constitution)
3. **tasks.md** — Numbered atomic tasks, ordered, parallelizable ones marked [P]
4. **contracts/** — API contracts (methods, inputs, outputs, errors) → become tests

**Concrete example (spec 005-mcp-server):**

```markdown
### User Story 1 — Weather Forecast (P1)
Given a GPS point (lat 47.32, lon 0.98) and a date (tomorrow),
When the agent calls get_weather_forecast,
Then it receives: temperature, wind (speed + direction), cloud cover,
     precipitation risk, for each 3-hour time slot.

### Acceptance Criteria
- AC-1: Returns data for the next 7 days
- AC-2: Includes wind at multiple altitudes (surface, 500m, 1000m)
- AC-3: Timeout < 3s, automatic retry, 15 min cache
- AC-4: Graceful error if API is unavailable
```

**Why this is essential:**
Specs are the "architect's blueprints". Without them, each agent codes whatever it wants → inconsistency. With them, the tasks.md are precise, testable, and Squad can route them.

---

### Phase 2 — Squad: Defining WHO Does WHAT

**When:** When the specs are written. Squad distributes the tasks.

**Structure created:**
```
.squad/
├── team.md                          ← Full roster
├── routing.md                       ← Work-type → agent matrix
├── decisions.md                     ← Team decisions
├── ceremonies.md                    ← Rituals (review, handoff)
│
├── agents/
│   ├── zephyr/charter.md            ← Lead / Architect
│   ├── nimbus/charter.md            ← Backend Agent + MCP Server
│   ├── stratus/charter.md           ← Data Engineer (KQL, Activator, Event Stream)
│   ├── cirrus/charter.md            ← Ontology Engineer (Fabric IQ)
│   ├── cumulus/charter.md           ← Frontend (CopilotKit, React, map)
│   ├── mistral/charter.md           ← QA / Benchmarks / Tests
│   ├── aura/charter.md              ← Spec Engineer (drives Spec-Kit)
│   └── scribe/charter.md            ← Logger / Decisions / Feedback
│
├── skills/
│   ├── spec-kit/SKILL.md            ← How to use Spec-Kit
│   ├── squad-conventions/SKILL.md   ← Team conventions
│   └── fabric-patterns/SKILL.md     ← Fabric RTI+IQ patterns
│
└── decisions/
    └── inbox/                        ← Decisions pending merge
```

**Routing — Who does what:**

```markdown
| Work type                 | Primary agent  | Review agent |
|---------------------------|----------------|--------------|
| Spec writing (spec-kit)   | Aura           | Zephyr       |
| Python / IoT simulator    | Nimbus         | Mistral      |
| TypeScript / MCP server   | Nimbus         | Mistral      |
| KQL / Eventhouse          | Stratus        | Zephyr       |
| Activator / Reflex rules  | Stratus        | Nimbus       |
| Fabric IQ / Ontology      | Cirrus         | Zephyr       |
| React / CopilotKit / UI   | Cumulus        | Nimbus       |
| Agent orchestration       | Nimbus         | Zephyr       |
| Tests / Benchmarks        | Mistral        | Stratus      |
| Architecture decisions    | Zephyr         | All          |
| Session logging           | Scribe         | —            |
| Product feedback          | Scribe         | All          |
```

**Charter example (Stratus — Data Engineer):**

```markdown
# Stratus — Data Engineer
> "Data must flow like the wind — without friction, without loss."

## Identity
- **Name:** Stratus
- **Role:** Data Engineer — KQL, Eventhouse, Event Stream, Activator
- **Expertise:** Time-series data, streaming ingestion, real-time alerting
- **Style:** Precise, performance-oriented, thinks in latency and throughput

## What I Own
- KQL tables (schema, update policies, materialized views)
- Event Stream configuration (ingestion mapping)
- Activator/Reflex rules (conditions, actions)
- Reference KQL queries (library)

## Boundaries
- **I handle:** Everything related to RTI (Event Stream, Eventhouse, Activator, KQL Dashboard)
- **I don't handle:** Fabric IQ ontology (→ Cirrus), Agent code (→ Nimbus), UI (→ Cumulus)
- **When unsure:** I ask Zephyr

## Collaboration
- I read Aura's specs (spec-kit) before coding
- I provide KQL endpoints to Nimbus for the agent
- I coordinate with Cirrus for ontology enrichment → alerts
```

**How Squad uses Spec-Kit tasks:**
```mermaid
graph LR
    SPEC["📋 Spec-Kit<br/>tasks.md<br/>T001: Create balloon_telemetry table<br/>T002: Strong wind update policy<br/>T003: Materialized view positions<br/>T004: Test arg_max query"]
    ROUTE["👥 Squad routing.md<br/>KQL → Stratus<br/>Tests → Mistral"]
    STR["🌩️ Stratus<br/>Implements T001, T002, T003<br/>in TDD with Agent Forge<br/>context (.github/skills/)"]
    MIS["💨 Mistral<br/>Implements T004<br/>Verifies Stratus's<br/>tests"]
    REVIEW["🌪️ Zephyr<br/>Architecture review<br/>Validates decisions"]

    SPEC --> ROUTE
    ROUTE --> STR
    ROUTE --> MIS
    STR --> REVIEW
    MIS --> REVIEW
```

---

## Summary: The Complete Flow

```mermaid
graph LR
    subgraph STEP0["Step 0 — AGENT FORGE"]
        AF["forge init<br/>Generates .github/<br/>agents + skills +<br/>instructions + prompts"]
    end

    subgraph STEP1["Step 1 — SPEC-KIT"]
        S1["/speckit.specify<br/>7 features<br/>specs + contracts"]
        S2["/speckit.plan<br/>Technical plans"]
        S3["/speckit.tasks<br/>~100 atomic<br/>TDD tasks"]
    end

    subgraph STEP2["Step 2 — SQUAD"]
        SQ1["Routing<br/>Tasks → specialized<br/>agents"]
        SQ2["Agents work<br/>in parallel<br/>with Agent Forge context"]
        SQ3["Cross-reviews<br/>Tracked decisions"]
    end

    subgraph STEP3["Step 3 — DELIVERY"]
        D1["Tested code"]
        D2["Specs = living documentation"]
        D3["Decisions = audit trail"]
        D4["/speckit.check<br/>Final compliance"]
    end

    AF -->|"Copilot understands<br/>the project"| S1
    S1 --> S2
    S2 --> S3
    S3 -->|"tasks.md distributed"| SQ1
    SQ1 --> SQ2
    SQ2 --> SQ3
    SQ3 --> D1
    SQ3 --> D2
    SQ3 --> D3
    D1 --> D4
```

## What Each Tool Produces

| Tool | Files produced | Consumed by | Analogy |
|---|---|---|---|
| **Agent Forge** | `.github/agents/`, `.github/skills/`, `.github/instructions/`, `.github/prompts/`, `.vscode/mcp.json` | Copilot (at every interaction) | Training the workers for the job site |
| **Spec-Kit** | `.specify/`, `specs/*/spec.md`, `plan.md`, `tasks.md`, `contracts/` | Squad (for routing) + Copilot (for implementing) | Architect's blueprints |
| **Squad** | `.squad/team.md`, `routing.md`, `agents/*/charter.md`, `decisions/`, `skills/` | Copilot (to know which role to play) | Site foreman |

## The Key Interaction Between the 3

```mermaid
graph LR
    DEV["👤 Developer<br/>requests a feature"]
    AF_CTX[".github/skills/<br/>Copilot knows that<br/>Fabric IQ uses<br/>entities with relations"]
    SK_SPEC["specs/004/spec.md<br/>6 entities, N:N relations<br/>Given/When/Then"]
    SK_TASKS["specs/004/tasks.md<br/>T001: Create Balloon entity<br/>T002: Create Pilot entity<br/>T003: certified_for relation"]
    SQ_ROUTE[".squad/routing.md<br/>Ontology → Cirrus"]
    CIRRUS["🌤️ Cirrus<br/>charter: Fabric IQ expert<br/>Reads the fabric-iq skill<br/>Reads the spec + contract<br/>Implements T001-T003"]
    CODE["✅ Entities created<br/>Tests pass<br/>Decision logged"]

    DEV --> SK_SPEC
    SK_SPEC --> SK_TASKS
    SK_TASKS --> SQ_ROUTE
    SQ_ROUTE --> CIRRUS
    AF_CTX -->|"domain context"| CIRRUS
    CIRRUS --> CODE
```

When Cirrus (Squad agent) works on task T001 "Create Balloon entity":
1. **Agent Forge** provides the context: `.github/skills/fabric-iq/SKILL.md` explains how Fabric IQ works
2. **Spec-Kit** provides the WHAT: `specs/004/contracts/ontology-entities.contract.md` describes exactly the properties and relations
3. **Squad** provides the WHO: `charter.md` says that Cirrus is the ontology expert, that he must ask Zephyr for architecture decisions
