# 🎈 SkyNav — Intelligent Hot Air Balloon Tracking Platform

## Project Vision

**SkyNav** is a hot air balloon fleet management platform that demonstrates the full integration of the Microsoft Fabric ecosystem: **Real-Time Intelligence**, **Fabric IQ (Ontology)**, and a **Custom Workload** embedding an AI agent built with **CopilotKit** and **MCP tools** to consume external data.

**Pitch:** An aerial tourism company operates a fleet of IoT-equipped hot air balloons in the Vallée de la Loire. The SkyNav agent helps pilots and dispatch plan flights, monitor the fleet in real time, and ensure safety by cross-referencing internal telemetry with external weather/regulatory data.

---

## Scoring & Gaps Analysis

| Criterion | Pts | SkyNav Coverage | Target Score |
|---|---|---|---|
| **Uniqueness** | 15 | Hot air balloons = original, strong Vallée de la Loire narrative, not another retail/finance project | 14/15 |
| **Reusability** | 15 | Cross-industry pattern, templates, formal adaptation guide per asset | 14/15 |
| **End-to-End RTI + IQ** | 30 | Complete pipeline: Event Stream → Eventhouse → Dashboard → **Activator/Reflex** → IQ ontology enriches each stage | 27/30 |
| **Product Feedback** | 20 | Structured template (severity, repro steps, impact), intentional stress-test areas | 17/20 |
| **Use Case Strength** | 20 | Air safety + tourism + operational ROI, transferable cross-industry | 18/20 |
| **TOTAL** | **100** | | **~90/100** |

---

## Hackathon Tracks Coverage

SkyNav covers all **4 tracks** of the hackathon:

| Track | SkyNav Coverage |
|---|---|
| **1. Demos & Storytelling** | 4 end-to-end scenarios: flight planning, live monitoring, emergency rerouting, historical analysis. Flow: sensor event → real-time insight → agent action |
| **2. Compete Decks** | RTI+IQ architecture vs point solutions (Splunk/Datadog for monitoring, Palantir for ontology, custom glue code). Battle cards and objection handling included |
| **3. Benchmarks & Comparisons** | Reproducible scripts: Event Stream → Eventhouse ingestion latency, ontology query response time, end-to-end sensor → agent alert latency |
| **4. Field Assets & Accelerators** | Workspace template (Eventstream+Eventhouse+Dashboard+Activator), IoT Fleet ontology template, KQL library, modular MCP server, CopilotKit workload template |

---

## Alignment with Hackathon Goals

### 🎓 Goal 1 — Hands-on learning of Fabric IQ

| What We Learn | How SkyNav Explores It |
|---|---|
| **Ontology modeling** | 6 interconnected entities (Balloon, Pilot, Flight, Site, RestrictedZone, WeatherWindow) with N:N, 1:N relationships, typed and geospatial properties |
| **Reference data ingestion** | Loading realistic Vallée de la Loire data (real sites, CTR/TMA airspace zones, fictional pilots) |
| **Ontological queries** | The agent queries Fabric IQ in natural language: "which night-flight certified pilots are available tomorrow?", "which landing sites within 10 km?" |
| **Complex relationships** | Navigation between entities: Balloon → certified Pilots → available Flights → departing Sites → nearby RestrictedZones |
| **RTI ↔ IQ integration** | Real-time cross-referencing: Eventhouse telemetry (balloon position) enriched by ontology (pilot name, flight details, nearest site) |
| **Limitations & edge cases** | Geospatial ontology (zone polygons), temporal entities (past/future flights), hierarchies (nested zones) |

**Guided Fabric IQ Exercises:**
1. Create the `Balloon` entity with its properties → test a simple query
2. Add `Pilot` and the `certified_for` relationship → navigation query
3. Model `RestrictedZone` with GeoJSON geometry → spatial query
4. Create `Flight` linking all entities → multi-hop query
5. Load reference data → validate completeness
6. Connect the agent → natural language query vs structured query

### 🎬 Goal 2 — Reusable demos for customer conversations

The hot air balloon scenario is **immediately transferable** to real customer use cases:

| SkyNav Scenario | Customer Transposition |
|---|---|
| Hot air balloon fleet + IoT sensors | Vehicle fleet, drones, industrial equipment |
| Real-time telemetry (GPS, sensors) | Industrial IoT, infrastructure monitoring |
| Balloon/Pilot/Flight/Site ontology | Asset/Operator/Mission/Location (any domain) |
| Restricted zones + regulations | Compliance, geofencing, business constraints |
| Intelligent planning agent | Business copilot (dispatch, planning, decision support) |
| External data (weather, NOTAM) | Contextual enrichment (market, regulations, partners) |

**3 turnkey demos (15 min each):**
1. **"RTI in Action"** — The simulator pushes telemetry → live dashboard on map → Activator triggers alerts → immediate wow effect
2. **"The Ontology That Speaks"** — Step-by-step modeling in Fabric IQ → navigation queries → cross-referencing with RTI → understanding the value of ontology
3. **"The Agent That Decides"** — Natural conversation → the agent orchestrates weather + telemetry + ontology → intelligent flight plan → the future of the business copilot

### 🚀 Goal 3 — Empower to run PoCs with customers

**Reusable assets produced by the hackathon:**

| Asset | PoC Reusability |
|---|---|
| **Configurable IoT Simulator** | Replace "balloon" with any customer asset → generate realistic data without waiting for real IoT |
| **Eventhouse KQL Templates** | Standard queries (current position, history, anomalies, alerts) adaptable to any telemetry scenario |
| **Activator Rules** | Alert patterns (thresholds, geofencing, trends) reusable for any IoT |
| **Fabric IQ Ontology Model** | Reproducible Asset/Operator/Mission/Location/Constraint ontology pattern |
| **Modular MCP Server** | Each MCP tool is independent → replace weather with market data, NOTAM with customer regulations |
| **Fabric Workload Template** | Custom workload skeleton with CopilotKit ready to customize |
| **Scripted Demo Scenarios** | Adaptable sample conversations using customer vocabulary |

**3-day PoC Methodology:**
- **Day 1**: Adapt the ontology to the customer domain + configure RTI + Activator
- **Day 2**: Connect data sources (replace simulator with real customer data)
- **Day 3**: Customize the agent + demo

### 🐛 Goal 4 — Help improve the product (feedback, bugs, scenarios)

**Intentional stress-test areas in SkyNav:**

| Area Tested | Expected Questions / Feedback |
|---|---|
| **Geospatial ontology** | Does Fabric IQ handle GeoJSON properties (polygons, points) well? Are spatial queries ("sites within X km") supported? |
| **N:N relationships with attributes** | Pilot↔Balloon relationship with "certification_date" attribute — supported in Fabric IQ? |
| **Temporal entities** | Past/future flights in the same entity — how does Fabric IQ handle the temporal dimension? |
| **RTI ↔ IQ cross-referencing** | Real-time enrichment latency? Query API from an external agent? |
| **Activator + IQ** | Can the ontology be referenced in Activator conditions? E.g.: "alert if balloon approaches a RestrictedZone" |
| **Ontology data volume** | Scalability: 100 balloons, 500 flights, 50 zones — multi-hop query performance? |
| **Natural language → ontology** | Quality of question interpretation in French? Ambiguity handling? |
| **Workload Extensibility Kit** | Ease of CopilotKit integration? Frontend/backend SDK limitations? |
| **Event Stream → Eventhouse** | Ingestion reliability in burst mode (N balloons × 1 msg/5s)? End-to-end latency? |
| **Activator → Webhook** | Webhook trigger reliability? Activator → action latency? Retry policy? |

**Edge-case scenarios to report:**
- What happens when a restricted zone overlaps a launch site?
- Ontological query involving 4+ hops (Site → Flight → Pilot → Certification → Balloon → Maintenance)
- Real-time update of an ontological entity (balloon goes into maintenance during a flight)
- Agent that must combine 3+ MCP tools + 2 Fabric queries in a single response
- Activator that must evaluate a condition involving a KQL JOIN + ontology lookup

### 📝 Product Feedback Template (to fill in during the hackathon)

For each feedback item, use this structured format:

| Field | Description |
|---|---|
| **ID** | FB-001, FB-002, ... |
| **Component** | Event Stream / Eventhouse / RT Dashboard / Activator / Fabric IQ / Workload SDK |
| **Type** | Bug / Limitation / Feature Request / Documentation Gap |
| **Severity** | Critical / Major / Minor / Enhancement |
| **Title** | Short description |
| **Description** | What we tried to do, what happened, what we expected |
| **Repro Steps** | Steps to reproduce |
| **Business Impact** | Why this matters for a customer |
| **Workaround** | Workaround found (if applicable) |
| **Suggestion** | How the product could solve this |

---

## Global Architecture

```mermaid
graph LR
    subgraph EXT["☁️ External Data"]
        METEO["🌤️ Open-Meteo<br/>Weather & Winds"]
        NOTAM["📡 NOTAM / SIA<br/>Airspace Zones"]
        GEO["🗺️ OSM / Nominatim<br/>Geocoding & POI"]
        EPHEM["🌅 Ephemeris<br/>Sunrise/Sunset"]
    end

    subgraph SIM["📡 IoT Simulator"]
        IOT["🎈 N Hot Air Balloons<br/>GPS, Altitude, Propane<br/>Wind, Temperature"]
    end

    subgraph FABRIC["Microsoft Fabric Workspace"]
        subgraph WORKLOAD["🛠️ SkyNav Workload"]
            AGENT["🤖 AI Agent<br/>CopilotKit + LangChain"]
            MCP["🔌 MCP Server<br/>External Tools"]
            FTOOLS["🔧 Fabric Tools<br/>KQL + Ontology"]
        end

        subgraph RTI["⚡ Real-Time Intelligence"]
            ES["Event Stream<br/>Ingestion"]
            EH["Eventhouse<br/>balloon_telemetry<br/>weather_observations<br/>flight_alerts"]
            DASH["📊 RT Dashboard<br/>Map + Metrics"]
            ACT["🔔 Activator / Reflex<br/>Real-time Rules<br/>Action Triggering"]
        end

        subgraph IQ["🧠 Fabric IQ"]
            ONT["Ontology<br/>Balloon · Pilot · Flight<br/>Site · Zone · Weather"]
        end

        subgraph ACTIONS["⚡ Triggered Actions"]
            TEAMS["📨 Teams Notif"]
            PBI["📊 Power BI Alert"]
            WEBHOOK["🔗 Webhook → Agent"]
        end
    end

    IOT -->|"telemetry stream"| ES
    ES --> EH
    EH --> DASH
    EH -->|"trigger conditions"| ACT
    ACT -->|"wind > 25 km/h"| TEAMS
    ACT -->|"propane < 20%"| PBI
    ACT -->|"restricted zone"| WEBHOOK
    WEBHOOK -->|"triggers rerouting"| AGENT
    METEO --> MCP
    NOTAM --> MCP
    GEO --> MCP
    EPHEM --> MCP
    MCP --> AGENT
    FTOOLS --> AGENT
    EH -->|"KQL queries"| FTOOLS
    ONT -->|"ontology queries"| FTOOLS
    ONT -->|"enriches alerts"| ACT
    AGENT -->|"enriched insights"| DASH
```

### End-to-end RTI + IQ Pipeline (30 pts criterion)

```mermaid
graph LR
    INGEST["1️⃣ INGEST<br/>Event Stream<br/>Sensor Telemetry<br/>5s interval"]
    ANALYZE["2️⃣ ANALYZE<br/>Eventhouse KQL<br/>Anomaly Detection<br/>Real-time Aggregations"]
    VISUALIZE["3️⃣ VISUALIZE<br/>RT Dashboard<br/>Live Fleet Map<br/>Metrics & Alerts"]
    ACT["4️⃣ ACT<br/>Activator/Reflex<br/>→ Teams notif<br/>→ Agent rerouting<br/>→ Power BI alert"]
    ONTOLOGY["5️⃣ ONTOLOGY<br/>Fabric IQ enriches<br/>each stage<br/>Business Context"]

    INGEST -->|"< 2s"| ANALYZE
    ANALYZE -->|"< 1s"| VISUALIZE
    ANALYZE -->|"trigger rules"| ACT
    ONTOLOGY -->|"enriches"| ANALYZE
    ONTOLOGY -->|"enriches"| VISUALIZE
    ONTOLOGY -->|"enriches"| ACT
```

**Each RTI component is used:**

| RTI Component | Usage in SkyNav | Demonstration |
|---|---|---|
| **Event Stream** | Telemetry ingestion N balloons × 1 msg/5s | Simulator → Event Stream → live data |
| **Eventhouse** | 3 KQL tables, update policies, materialized views for alerts | Fleet position queries, history, anomalies |
| **RT Dashboard** | Real-time map + metrics + alerts | Dispatch view with balloon positions |
| **Activator / Reflex** | 5 rules triggering automatic actions | Strong wind → Teams, Low propane → alert, Restricted zone → agent rerouting |
| **Fabric IQ (Ontology)** | 6 entities enriching the entire pipeline | Business context at each stage |

### Activator / Reflex Rules

| Rule | KQL Condition | Triggered Action | IQ Enrichment |
|---|---|---|---|
| **🌬️ Strong wind** | `wind_speed_kmh > 25` for 30s | Teams notification to pilot + dispatch | Pilot name, flight # from IQ |
| **⛽ Low propane** | `propane_level_pct < 20` | Power BI alert + "landing recommended" notification | Nearby landing sites from IQ |
| **🚫 Restricted zone approach** | Distance < 2km from a `RestrictedZone` | Webhook → SkyNav Agent → rerouting recommendation | Zone details (type, ceiling, authority) from IQ |
| **📉 Rapid descent** | `vertical_speed_ms < -3` for 15s | Critical Teams alert + incident log | Balloon info (model, last inspection) from IQ |
| **🔋 Low battery** | `battery_pct < 15` | Ground maintenance notification | Balloon maintenance history from IQ |

---

## Track 1 — Demos & Storytelling: End-to-end Data Flow

```mermaid
graph LR
    E["🎈 Event<br/>Balloon sensor<br/>sends telemetry"]
    I["⚡ Insight<br/>KQL detects<br/>strong wind 28km/h"]
    V["📊 Visualize<br/>Dashboard shows<br/>alert on map"]
    A["🔔 Activator<br/>Triggers Teams notif<br/>+ agent webhook"]
    R["🤖 Agent Action<br/>Recommends descent<br/>to 300m → Montlouis"]

    E -->|"Event Stream<br/>< 2s"| I
    I -->|"RT Dashboard<br/>< 1s"| V
    I -->|"Activator rule<br/>immediate"| A
    A -->|"Webhook<br/>< 1s"| R
```

### Demo Scenarios (sample conversations)

#### 🎯 Scenario 1: Flight Planning

```mermaid
graph LR
    U["👤 User<br/>Flight 6 passengers<br/>tomorrow, Chenonceau"]
    G["🗺️ Geocoding<br/>Chenonceau → GPS"]
    W["🌤️ Weather<br/>D+1 Forecast"]
    V["🌬️ Winds<br/>Altitude Profile"]
    S["🌅 Sun<br/>Sunrise 07:12"]
    O["🧠 Ontology<br/>Site + Balloon<br/>+ Available Pilot"]
    N["📡 NOTAM<br/>Restricted Zones"]
    P["📋 Flight Plan<br/>Score 82/100<br/>Takeoff 07:30"]

    U --> G
    U --> W
    U --> V
    U --> S
    U --> O
    U --> N
    G --> P
    W --> P
    V --> P
    S --> P
    O --> P
    N --> P
```

```
👤 "I want to organize a flight for 6 passengers tomorrow morning
    departing from Chenonceau. Is it possible?"

🤖 → "Tomorrow morning is favorable ✅ (score 82/100). Calm wind 8 km/h
      direction NE. I suggest a takeoff at 07:30 with the balloon
      'L'Étoile de Loire' (8 seats) piloted by Marie Dupont.
      The wind will carry toward Amboise — perfect for a castle flyover.
      Would you like me to create the flight plan?"
```

#### 🎯 Scenario 2: Real-time Monitoring

```mermaid
graph LR
    U["👤 Where are<br/>our balloons?"]
    KQL["📊 KQL Query<br/>Current positions<br/>airborne balloons"]
    ONT["🧠 Ontology<br/>Names, pilots,<br/>flight details"]
    ALR["⚠️ Alerts<br/>Active Activator alerts"]
    R["🤖 Response<br/>3 balloons in flight<br/>1 wind alert"]

    U --> KQL
    U --> ONT
    U --> ALR
    KQL --> R
    ONT --> R
    ALR --> R
```

```
👤 "Where are our balloons in flight?"

🤖 → "3 hot air balloons currently in flight:
      🎈 L'Étoile de Loire — Alt 450m, above Château de Chenonceau,
         propane 72%, all nominal
      🎈 Le Vent d'Ouest — Alt 380m, approaching Amboise,
         ⚠️ rising wind (22 km/h) — Activator notified the pilot
      🎈 Le Soleil Royal — Descending toward the Chaumont site,
         estimated landing in 12 min"
```

#### 🎯 Scenario 3: Activator-triggered Rerouting

```mermaid
graph LR
    CAP["📡 Sensor<br/>BALLOON-003<br/>wind 28km/h"]
    ACT["🔔 Activator<br/>Strong wind rule<br/>triggered"]
    TEAMS["📨 Teams<br/>Pilot notif<br/>+ dispatch"]
    WH["🔗 Webhook<br/>→ SkyNav Agent"]
    T["📡 Telemetry<br/>Position + wind<br/>520m, 28km/h NE"]
    WP["🌬️ Wind Profile<br/>MCP Tool<br/>300m → 12km/h E"]
    IQ["🧠 Ontology<br/>Landing sites<br/>+ restricted zones"]
    R["🤖 Recommendation<br/>Descend to 300m<br/>→ Montlouis 15min"]

    CAP --> ACT
    ACT --> TEAMS
    ACT --> WH
    WH --> T
    WH --> WP
    WH --> IQ
    T --> R
    WP --> R
    IQ --> R
```

```
🔔 Activator automatically triggers on BALLOON-003 (wind > 25 km/h)

🤖 → "⚠️ AUTOMATIC ALERT — BALLOON-003 is at 520m with 28 km/h NE wind.
      Recommendation: descend to 300m where wind is 12 km/h direction E.
      This would lead toward the Montlouis landing site (8 km, 15 min).
      Alternatively, there is a certified field at Saint-Martin 4 km south.
      No restricted zones on either trajectory. ✅
      Pilot Jean Moreau has been notified via Teams."
```

#### 🎯 Scenario 4: Historical Analysis

```mermaid
graph LR
    U["👤 Best time slots<br/>this week?"]
    H["📊 History<br/>Past flights<br/>by time slot"]
    M["🌤️ Weather<br/>7-day forecast"]
    D["🧠 Availability<br/>Pilots + Balloons"]
    R["📋 Table<br/>Recommended slots<br/>with scores"]

    U --> H
    U --> M
    U --> D
    H --> R
    M --> R
    D --> R
```

```
👤 "What are our best flight time slots this week
    based on history and forecasted weather?"

🤖 → Table of recommended time slots with flyability scores
```

---

## Track 2 — Compete Deck: RTI + IQ Positioning

### Architecture Comparison

```mermaid
graph LR
    subgraph BEFORE["❌ Before — Point Solutions"]
        A1["IoT Hub"] --> A2["Stream Analytics"]
        A2 --> A3["Cosmos DB"]
        A3 --> A4["Power BI"]
        A5["Custom Ontology<br/>Neo4j / Palantir"] --> A4
        A6["Custom Agent<br/>Glue code"] --> A3
        A6 --> A5
        A7["Custom Alerts<br/>Azure Functions"] --> A3
    end

    subgraph AFTER["✅ After — Fabric RTI + IQ"]
        B1["Event Stream"] --> B2["Eventhouse"]
        B2 --> B3["RT Dashboard"]
        B2 --> B6["Activator/Reflex"]
        B4["Fabric IQ<br/>Native Ontology"] --> B3
        B4 --> B6
        B5["Workload + Agent<br/>Fabric Integrated"] --> B2
        B5 --> B4
        B6 -->|"Auto actions"| B5
    end
```

### Battle Card: Fabric RTI + IQ vs Incumbents

| Dimension | Point Solutions | Fabric RTI + IQ | Advantage |
|---|---|---|---|
| **Real-time ingestion** | IoT Hub + Stream Analytics + separate storage | Event Stream → Eventhouse (1 integrated pipeline) | **Simplicity**: 1 service vs 3 |
| **Analytical queries** | Fragmented SQL or Splunk/Datadog (expensive) | Native KQL in Eventhouse, time-series optimized | **Performance + cost** |
| **Automatic actions** | Custom Azure Functions + Logic Apps | Native Activator/Reflex, visual rules | **No-code**: rules in minutes vs days |
| **Business model / Ontology** | Neo4j, Palantir Foundry, or custom code | Native Fabric IQ, integrated into the Fabric workspace | **Native integration**: no glue code |
| **AI Agent** | Custom development (LangChain + separate infra) | Fabric Workload + integrated CopilotKit | **Time-to-value**: agent within the ecosystem |
| **Governance** | Security silos per service | OneLake unified, Fabric workspace RBAC | **Unified governance** |
| **Total cost** | N licenses + integration + maintenance | Fabric capacity, all-inclusive | **TCO reduced 40-60%** |

### Objection Handling

| Objection | Response |
|---|---|
| "We already have Splunk/Datadog for monitoring" | RTI is not just monitoring — it's real-time analytics + Activator (auto actions) + ontology + AI agent in a single workspace. Splunk doesn't do ontology or agents. |
| "Palantir already does ontology" | Fabric IQ is native to the Microsoft data estate — no need for ETL pipelines to an external system. The ontology lives with the data and integrates with Activator. |
| "We can build this custom" | Sure, in 6-12 months. With Fabric, it's functional in days. SkyNav proves it. |
| "Real-time isn't our priority" | The Fabric IQ ontology also works in batch. But when the customer sees Activator trigger an action in 2 seconds, they'll want real-time. |
| "We already use Azure Functions for alerts" | Activator replaces the Functions+LogicApps glue code with visual rules. Near-zero maintenance vs custom code to maintain. |

---

## Track 3 — Benchmarks & Comparisons

### Reproducible Tests

```mermaid
graph LR
    subgraph BENCH["📏 Benchmark Suite"]
        B1["⏱️ Ingestion Latency<br/>Event Stream → Eventhouse<br/>Target < 2s"]
        B2["⏱️ KQL Query<br/>Fleet Position N balloons<br/>Target < 500ms"]
        B3["⏱️ Ontology Query<br/>Multi-hop 3+ entities<br/>Target < 1s"]
        B4["⏱️ Activator Trigger<br/>Condition → action<br/>Target < 3s"]
        B5["⏱️ End-to-end<br/>Sensor → Agent Alert<br/>Target < 5s"]
        B6["📈 Scalability<br/>10 → 100 → 1000 balloons<br/>Latency vs volume"]
    end

    B1 --> SCRIPT["📝 Reproducible<br/>Python Scripts<br/>+ JSON Results"]
    B2 --> SCRIPT
    B3 --> SCRIPT
    B4 --> SCRIPT
    B5 --> SCRIPT
    B6 --> SCRIPT
```

| Benchmark | Metric | Method | Script |
|---|---|---|---|
| **Ingestion latency** | Time between sensor emission and KQL availability | Timestamp embedded in message, compared to KQL `ingestion_time()` | `benchmark_ingestion.py` |
| **KQL query perf** | Response time for `arg_max` on N balloons | 100 consecutive queries, P50/P95/P99 percentiles | `benchmark_kql.py` |
| **Ontology query perf** | Multi-hop query response time | "certified pilot + available balloon + active site" query × 100 | `benchmark_ontology.py` |
| **Activator latency** | Time from condition detected → action triggered | Send triggering message + measure webhook reception | `benchmark_activator.py` |
| **End-to-end latency** | Sensor → alert visible in agent | Send message with unique marker, measure until agent response | `benchmark_e2e.py` |
| **Scale test** | Latency as a function of simultaneous balloon count | Ramp from 10 to 1000 balloons, measure at each tier | `benchmark_scale.py` |

### Expected Comparison

| Metric | Fabric RTI + IQ | Azure DIY (IoTHub+SA+CosmosDB+Functions) | Splunk + Custom |
|---|---|---|---|
| Ingestion latency | ~1-2s | ~3-5s | ~2-4s |
| Query (fleet position) | ~200ms | ~500ms-1s | ~1-3s |
| Ontology multi-hop | ~500ms-1s | N/A (no ontology) | N/A |
| Alert trigger → action | ~2-3s (Activator) | ~5-10s (Functions cold start) | ~3-8s |
| Setup time | ~2h | ~2 days | ~1 week |
| Services to manage | 1 (Fabric) | 5+ | 3+ |

---

## Track 4 — Field Assets & Accelerators

### Workspace Template

```mermaid
graph LR
    subgraph TEMPLATE["📦 SkyNav Workspace Template"]
        ES["Event Stream<br/>Pre-configured<br/>Schema balloon_telemetry"]
        EH["Eventhouse<br/>3 KQL tables<br/>+ update policies"]
        DASH["RT Dashboard<br/>Map + metrics<br/>+ alerts"]
        ACTIV["Activator<br/>5 real-time rules<br/>Teams + Webhook"]
        IQ_T["Fabric IQ<br/>6 entities<br/>+ relations"]
        WL["Workload Agent<br/>CopilotKit<br/>+ MCP Server"]
    end

    ES --> EH
    EH --> DASH
    EH --> ACTIV
    IQ_T --> WL
    IQ_T --> ACTIV
    EH --> WL
    ACTIV -->|"webhook"| WL

    ADAPT["🔧 Client Adaptation<br/>Rename entities<br/>Adjust schema<br/>Connect sources"]

    TEMPLATE --> ADAPT
```

### Field Assets Deliverables

| Asset | Format | Estimated Adaptation | Guide Included |
|---|---|---|---|
| **Workspace template** | Fabric workspace export | Import + rename entities | `GUIDE_workspace.md` |
| **Ontology template** | JSON/YAML Fabric IQ definition | Replace Balloon→Asset, Pilot→Operator, etc. | `GUIDE_ontology.md` |
| **KQL Library** | `.kql` files (15 queries) | Change table/column names | `GUIDE_kql.md` |
| **Activator rules** | Rules export + documentation | Adjust thresholds and actions | `GUIDE_activator.md` |
| **IoT Simulator** | Configurable Python script | Change JSON schema + GPS coordinates | `GUIDE_simulator.md` |
| **MCP Server** | Modular TypeScript package | Add/remove tools based on domain | `GUIDE_mcp.md` |
| **Agent prompt templates** | Markdown system prompts | Adapt business vocabulary | `GUIDE_agent.md` |
| **Benchmark suite** | Python scripts + notebooks | Run as-is | `GUIDE_benchmarks.md` |
| **Compete deck** | PowerPoint + battle cards | Customize with client data | `GUIDE_compete.md` |

### Quick Adaptation Guide (included with each asset)

Each `GUIDE_*.md` follows the same format:

```
## What
Description of the asset and what it does

## Why
Value for the client

## How to Adapt
1. Step 1: What needs to change (with before/after examples)
2. Step 2: Specific configuration
3. Step 3: Validation

## Name Mapping
| SkyNav (demo) | Your Domain | Logistics Example | Healthcare Example |
|---|---|---|---|
| Balloon | [Your Asset] | Truck | Medical Equipment |
| Pilot | [Your Operator] | Driver | Technician |
| Flight | [Your Mission] | Delivery | Intervention |
| Site | [Your Location] | Depot | Hospital |
| RestrictedZone | [Your Constraint] | Congested Zone | Sterile Zone |

## Estimated Adaptation Time
< 1 day for a CSA/field engineer
```

### Generic Cross-Industry Ontology

```mermaid
graph LR
    subgraph SKYNAV["🎈 SkyNav — Demo"]
        SB["Balloon"]
        SP["Pilot"]
        SF["Flight"]
        SS["Site"]
        SZ["RestrictedZone"]
        SW["WeatherWindow"]
    end

    subgraph GENERIC["🏭 Generic Pattern"]
        GA["Asset"]
        GO["Operator"]
        GM["Mission"]
        GL["Location"]
        GC["Constraint"]
        GX["Context"]
    end

    subgraph EXAMPLES["📋 Client Examples"]
        E1["🚛 Logistics<br/>Truck · Driver<br/>Delivery · Depot"]
        E2["🏥 Healthcare<br/>Equipment · Technician<br/>Intervention · Hospital"]
        E3["⚡ Energy<br/>Turbine · Engineer<br/>Maintenance · Power Plant"]
        E4["🏗️ Construction<br/>Machine · Operator<br/>Job Site · Site"]
    end

    SB -.->|"="| GA
    SP -.->|"="| GO
    SF -.->|"="| GM
    SS -.->|"="| GL
    SZ -.->|"="| GC
    SW -.->|"="| GX

    GA --> E1
    GA --> E2
    GA --> E3
    GA --> E4
```

---

## 1. Real-Time Intelligence — Eventhouse

### KQL Tables in the Eventhouse

#### `balloon_telemetry`
Sensor data sent every 5 seconds by each hot air balloon.

| Column              | Type     | Description                              |
|---------------------|----------|------------------------------------------|
| `timestamp`         | datetime | UTC timestamp                            |
| `balloon_id`        | string   | Unique balloon identifier                |
| `latitude`          | real     | GPS latitude position                    |
| `longitude`         | real     | GPS longitude position                   |
| `altitude_m`        | real     | Altitude in meters (barometric)          |
| `ground_speed_kmh`  | real     | Ground speed in km/h                     |
| `heading_deg`       | real     | Heading in degrees (0-360)               |
| `vertical_speed_ms` | real     | Vertical speed m/s (+climb/-descent)     |
| `envelope_temp_c`   | real     | Envelope temperature (°C)                |
| `ambient_temp_c`    | real     | Ambient temperature (°C)                 |
| `pressure_hpa`      | real     | Atmospheric pressure (hPa)               |
| `wind_speed_kmh`    | real     | Wind measured at balloon (km/h)          |
| `wind_dir_deg`      | real     | Wind direction (°)                       |
| `propane_level_pct` | real     | Remaining propane level (%)              |
| `battery_pct`       | real     | Onboard system battery (%)              |
| `passenger_count`   | int      | Number of passengers on board            |
| `flight_phase`      | string   | `preflight|ascent|cruise|descent|landed` |

#### `weather_observations`
Local weather observations pushed from ground stations.

| Column           | Type     | Description                        |
|------------------|----------|------------------------------------|
| `timestamp`      | datetime | Timestamp                          |
| `station_id`     | string   | Weather station ID                 |
| `latitude`       | real     | Station position                   |
| `longitude`      | real     | Station position                   |
| `temp_c`         | real     | Ground temperature                 |
| `humidity_pct`   | real     | Relative humidity                  |
| `wind_speed_kmh` | real     | Wind speed                         |
| `wind_gust_kmh`  | real     | Gusts                              |
| `wind_dir_deg`   | real     | Wind direction                     |
| `visibility_km`  | real     | Visibility                         |
| `cloud_base_m`   | real     | Cloud base (m)                     |
| `precipitation`  | string   | none / rain / fog / storm          |

#### `flight_alerts`
Alerts automatically generated by Activator + KQL update policies.

| Column        | Type     | Description                                |
|---------------|----------|--------------------------------------------|
| `timestamp`   | datetime | When the alert was triggered               |
| `balloon_id`  | string   | Affected balloon                           |
| `alert_type`  | string   | `low_fuel|strong_wind|restricted_zone|rapid_descent|low_battery` |
| `severity`    | string   | `info|warning|critical`                    |
| `message`     | string   | Human-readable alert description           |
| `latitude`    | real     | Position at the time of the alert          |
| `longitude`   | real     | Position at the time of the alert          |
| `action_taken`| string   | Activator action triggered (teams/webhook/pbi) |

### Key KQL Queries (examples)

```kql
// Current position of the entire fleet
balloon_telemetry
| summarize arg_max(timestamp, *) by balloon_id
| project balloon_id, latitude, longitude, altitude_m, flight_phase, propane_level_pct

// Strong wind detection (automatic alert via Activator)
balloon_telemetry
| where timestamp > ago(1m)
| where wind_speed_kmh > 25
| summarize avg_wind = avg(wind_speed_kmh), max_wind = max(wind_speed_kmh) by balloon_id

// GPS trace of a flight
balloon_telemetry
| where balloon_id == "BALLOON-007"
| where timestamp between (datetime(2026-03-04T06:00:00Z) .. datetime(2026-03-04T09:00:00Z))
| order by timestamp asc
| project timestamp, latitude, longitude, altitude_m

// Activator alerts from the last 24 hours
flight_alerts
| where timestamp > ago(24h)
| summarize count() by alert_type, severity
| order by count_ desc

// Propane consumption per flight (for optimization)
balloon_telemetry
| where flight_phase != "preflight"
| summarize min_propane = min(propane_level_pct), max_propane = max(propane_level_pct),
            duration_min = datetime_diff('minute', max(timestamp), min(timestamp))
  by balloon_id, bin(timestamp, 1d)
| extend consumption_pct = max_propane - min_propane
```

---

## 2. Fabric IQ — Hot Air Balloon Domain Ontology

### Entity and Relationship Graph

```mermaid
graph LR
    B["🎈 Balloon<br/>id · name · model<br/>volume · max_pax<br/>status"]
    P["👨‍✈️ Pilot<br/>id · name · license<br/>certifications<br/>flight_hours · status"]
    F["✈️ Flight<br/>id · date · status<br/>passengers · route<br/>distance · altitude"]
    S["📍 Site<br/>id · name · type<br/>lat/lon · elevation<br/>capacity"]
    Z["🚫 RestrictedZone<br/>id · name · type<br/>geometry · floor/ceiling<br/>authority · period"]
    W["🌤️ WeatherWindow<br/>id · date · window<br/>wind · temp · clouds<br/>flyability_score"]

    P -->|"certified_for (N:N)"| B
    P -->|"assigned_to"| F
    P -->|"home_base"| S
    B -->|"based_at"| S
    B -->|"has_flights"| F
    F -->|"departs_from"| S
    F -->|"lands_at"| S
    F -->|"uses_balloon"| B
    F -->|"piloted_by"| P
    F -->|"conditions"| W
    S -->|"near_zones (N:N)"| Z
```

### Entity Details

#### 🎈 Balloon (Hot Air Balloon)
- `id`: unique identifier (e.g.: BALLOON-007)
- `name`: christened name (e.g.: "L'Étoile de Loire")
- `model`: manufacturer model (e.g.: "Cameron A-210")
- `envelope_volume_m3`: envelope volume (e.g.: 5950)
- `max_passengers`: maximum passenger capacity
- `max_altitude_m`: maximum certified altitude
- `manufacture_date`: date of manufacture
- `last_inspection_date`: last inspection
- `status`: `operational | maintenance | grounded`

#### 👨‍✈️ Pilot
- `id`: identifier
- `name`: full name
- `license_number`: aeronautical license number
- `license_type`: BPL (Balloon Pilot License)
- `certifications`: list (e.g.: `night_flight`, `commercial`, `instructor`)
- `total_flight_hours`: total flight hours
- `status`: `active | on_leave | suspended`

#### ✈️ Flight
- `id`: flight identifier (e.g.: FLT-2026-0304-001)
- `planned_date`: planned date
- `planned_departure_time`: planned departure time
- `actual_departure_time`: actual departure time
- `actual_landing_time`: landing time
- `passenger_count`: number of passengers
- `status`: `planned | boarding | airborne | landed | cancelled`
- `cancellation_reason`: if cancelled
- `planned_route_geojson`: planned route (GeoJSON)
- `actual_route_geojson`: actual route (filled post-flight)
- `max_altitude_reached_m`: maximum altitude reached
- `distance_km`: distance traveled

#### 📍 Site (Flight Site)
- `id`: identifier
- `name`: name (e.g.: "Château de Chenonceau")
- `type`: `launch | landing | both`
- `latitude` / `longitude`: coordinates
- `elevation_m`: site elevation
- `surface_type`: `grass | field | parking`
- `max_balloons`: simultaneous capacity
- `access_notes`: access notes
- `owner_contact`: landowner contact
- `is_active`: boolean

#### 🚫 RestrictedZone (Prohibited / Regulated Zone)
- `id`: identifier
- `name`: name (e.g.: "CTR Tours Val de Loire")
- `zone_type`: `CTR | TMA | prohibited | danger | temporary`
- `geometry_geojson`: zone polygon (GeoJSON)
- `floor_altitude_m`: floor (0 = ground)
- `ceiling_altitude_m`: ceiling
- `authority`: responsible authority
- `active_from` / `active_to`: activity period (or permanent)
- `notam_reference`: NOTAM reference if temporary

#### 🌤️ WeatherWindow
- `id`: identifier
- `date`: date
- `window_start` / `window_end`: favorable time slot
- `location_lat` / `location_lon`: covered area
- `wind_speed_ground_kmh`: ground wind
- `wind_speed_altitude_kmh`: wind at altitude (500-1000m)
- `wind_direction_deg`: dominant direction
- `temperature_c`: forecast temperature
- `cloud_cover_pct`: cloud cover
- `precipitation_risk_pct`: precipitation risk
- `flyability_score`: score 0-100 (computed by the agent)

---

## 3. AI Agent — SkyNav Copilot (Fabric Workload)

### Technical Stack

```mermaid
graph LR
    UI["🖥️ Frontend<br/>CopilotKit UI<br/>React + Map"]
    AGENT["🤖 Agent Backend<br/>LangChain / SK<br/>Python or TS"]
    MCP["🔌 MCP Server<br/>External Tools<br/>8 tools"]
    FT["🔧 Fabric Tools<br/>KQL + Ontology<br/>5 tools"]
    ACT_WH["🔔 Activator<br/>Incoming Webhooks"]
    EH["⚡ Eventhouse"]
    IQ_A["🧠 Fabric IQ"]
    EXT["☁️ External APIs"]

    UI -->|"CopilotKit protocol"| AGENT
    AGENT -->|"MCP protocol"| MCP
    AGENT -->|"Fabric SDK"| FT
    ACT_WH -->|"webhook trigger"| AGENT
    MCP --> EXT
    FT --> EH
    FT --> IQ_A
```

### MCP Tools (external data)

| MCP Tool                | API Source              | Usage                                         |
|--------------------------|-------------------------|-----------------------------------------------|
| `get_weather_forecast`   | Open-Meteo API          | 7-day weather forecast for a GPS point        |
| `get_wind_profile`       | Open-Meteo / NOAA      | Wind profile by altitude (sounding)            |
| `get_notams`             | ICAO / SIA (aviation)   | Temporarily restricted zones                   |
| `geocode_location`       | Nominatim / OSM         | Convert a place name to coordinates            |
| `get_elevation`          | Open-Elevation API      | Terrain altitude for a GPS point               |
| `get_sunrise_sunset`     | Sunrise-Sunset API      | Sunrise/sunset times (dawn/dusk flights)       |
| `get_air_quality`        | OpenAQ                  | Air quality (visibility)                       |
| `search_poi`             | Overpass / OSM          | Tourist points of interest flown over          |

### Internal Tools (Fabric)

| Tool                     | Fabric Target           | Usage                                         |
|--------------------------|-------------------------|-----------------------------------------------|
| `query_telemetry`        | Eventhouse (KQL)        | Current position/state of balloons             |
| `query_ontology`         | Fabric IQ               | Query pilots, balloons, sites, flights         |
| `create_flight_plan`     | Fabric IQ + Lakehouse   | Create a new planned flight                    |
| `get_fleet_status`       | Eventhouse + Ontology   | Combined fleet view (state + metadata)         |
| `get_flight_history`     | Eventhouse              | Flight history (GPS traces)                    |

---

## 4. IoT Simulator (demo data)

```mermaid
graph LR
    SIM["🐍 Python Simulator"]
    CFG["⚙️ Config<br/>N balloons<br/>Scenarios<br/>Loire Coordinates"]
    WIND["🌬️ Wind Model<br/>By altitude layer<br/>Time-varying"]
    TRAJ["📍 Trajectory<br/>Wind-influenced<br/>Realistic"]
    JSON["📨 JSON Messages<br/>balloon_telemetry<br/>schema"]
    ES["⚡ Event Stream<br/>Fabric RTI"]

    CFG --> SIM
    WIND --> SIM
    SIM --> TRAJ
    TRAJ --> JSON
    JSON --> ES
```

- Generates realistic GPS positions (wind-influenced trajectory)
- Simulates altitude, temperature, and propane variations
- Sends data via Event Stream to the Eventhouse
- Pre-programmed scenarios: normal flight, strong wind, emergency landing
- **Activator scenario**: simulates entering a restricted zone to trigger rules

---

## 5. Implementation Plan

```mermaid
graph LR
    P1["Phase 1<br/>🏗️ Foundations<br/>Eventhouse + Event Stream<br/>+ Activator rules<br/>+ IoT Simulator"]
    P2["Phase 2<br/>🧠 Ontology<br/>Fabric IQ<br/>6 entities + data"]
    P3["Phase 3<br/>🔌 MCP Server<br/>8 external tools<br/>Weather, NOTAM, Geo..."]
    P4["Phase 4<br/>🤖 Workload + Agent<br/>CopilotKit<br/>4 scenarios + Activator webhooks"]
    P5["Phase 5<br/>🎬 Polish & Demo<br/>Dashboard, scripts<br/>Benchmarks, Deck<br/>Adaptation guides"]

    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
```

### Phase 1: Fabric Foundations
- Create the Eventhouse and KQL tables
- Configure the Event Stream for ingestion
- Configure the **5 Activator/Reflex rules** (wind, propane, zone, descent, battery)
- Develop the IoT simulator (with Activator scenarios)
- Validate real-time ingestion + Activator triggering

### Phase 2: Fabric IQ Ontology
- Model the entities in Fabric IQ
- Load reference data (balloons, pilots, sites, zones)
- Validate ontological queries
- Test Activator alert enrichment with the ontology

### Phase 3: MCP Server (external data)
- Implement MCP tools (weather, wind, NOTAM, geocoding, etc.)
- Test each tool independently
- Package the MCP server

### Phase 4: Fabric Workload + Agent
- Scaffold the workload with the Fabric Extensibility Kit
- Integrate CopilotKit for the conversational interface
- Connect the agent to MCP and Fabric tools
- Connect Activator webhooks → agent (rerouting scenario)
- Implement the demonstration scenarios

### Phase 5: Polish & Demo
- Real-time RT Dashboard (map + metrics)
- Scripted demo scenarios
- Reproducible benchmark suite
- Compete deck + battle cards
- **9 adaptation guides** (GUIDE_*.md)
- Documentation and README

---

## Technical Notes

- **Vallée de la Loire** chosen as the playground: iconic landscapes (castles), real hot air balloon flying area, interesting airspace regulations (proximity to Tours, Blois)
- **Hot air balloon flights** primarily take place at dawn and dusk (calm air, weak thermals) → the time slot is a key planning element
- **Typical altitude**: 300-1000m AGL → interactions with wind layers
- **Propane** is the fuel → limited endurance (1h-1h30 of flight) → critical management
- **Activator/Reflex** is the key component for the "End-to-End RTI+IQ" scoring → it closes the pipeline ingest→analyze→visualize→**act**
