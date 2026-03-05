# Tasks: IoT Telemetry Simulator

**Input**: Design documents from `/specs/001-iot-telemetry-simulator/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/telemetry-payload.md ✅, quickstart.md ✅

**Tests**: Included — plan.md Constitution Principle I mandates Spec-Driven TDD (red-green-refactor).

**Organization**: Tasks grouped by user story (5 stories: US1/US2 at P1, US3/US4 at P2, US5 at P3).

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5)
- All file paths relative to repository root

---

## Phase 1: Setup (Project Initialization)

**Purpose**: Create the project skeleton, dependency declarations, and package structure.

- [ ] T001 Create project directory structure: `src/simulator/`, `src/config/` per plan.md
- [ ] T002 Create `src/pyproject.toml` with Python 3.11+ target, dependencies (pydantic>=2.0, pydantic-settings, azure-eventhub, pyyaml), and dev dependencies (pytest, hypothesis)
- [ ] T003 [P] Create `src/requirements.txt` with pinned versions: pydantic, pydantic-settings, azure-eventhub, pyyaml, pytest, hypothesis
- [ ] T004 [P] Create `src/simulator/__init__.py` with package version string

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core data models, publisher abstraction, config loader, and test infrastructure that ALL user stories depend on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T005 Create frozen data models in `src/simulator/models.py`: FlightPhase enum (preflight, ascending, cruising, descending, landed), LaunchSite frozen model (Amboise lat 47.413/lon 0.985, Chenonceau lat 47.325/lon 1.070, Chaumont-sur-Loire lat 47.479/lon 1.182), WindLayer frozen model (altitude_min_m, altitude_max_m, base_speed_kmh, base_direction_deg, gust_intensity), BalloonConfig frozen model (balloon_id, name, envelope_type, max_passengers, propane_capacity_kg, launch_site, pilot_name), TelemetryPayload frozen model with all 14 fields per contracts/telemetry-payload.md and cross-field validators per data-model.md (landed→altitude=0, propane=0→landed, Loire Valley lat/lon bounds)
- [ ] T006 Add mutable and config models to `src/simulator/models.py`: FlightState mutable model (balloon_id, phase, lat/lon, altitude_m, heading_deg, speed_kmh, propane_level_pct, vertical_speed_mps, elapsed_s, waypoint_index), FleetConfig frozen model (balloons list, emit_interval_s default 5.0, scenario, event_hub_connection_string as SecretStr|None, event_hub_name), ScenarioConfig frozen model (name, wind_layers, max_wind_speed_kmh, propane_burn_multiplier, emergency_propane_drop, cruise_altitude_range)
- [ ] T007 [P] Create Publisher abstract base class in `src/simulator/publisher.py` with `async def publish(records: list[TelemetryPayload]) -> None` method and `async def close() -> None` per research R6
- [ ] T008 [P] Create default fleet YAML config in `src/config/fleet.yaml` with 3 balloons: balloon_id B-001/B-002/B-003, French names (e.g. "Le Roi Soleil", "Belle Étoile", "Loire Majestueuse"), distinct envelope types, passenger capacities, propane capacities, and one launch site each (Amboise, Chenonceau, Chaumont-sur-Loire), pilot names
- [ ] T009 Create config loader in `src/simulator/config.py`: pydantic-settings BaseSettings class reading SKYNAV_* env vars (SKYNAV_EVENTHUB_CONNECTION_STRING, SKYNAV_EVENTHUB_NAME, SKYNAV_SCENARIO, SKYNAV_FLEET_SIZE, SKYNAV_EMIT_INTERVAL), YAML fleet loading from `config/fleet.yaml`, publisher factory that returns ConsolePublisher when no connection string or EventHubPublisher when set
- [ ] T010 [P] Create shared pytest fixtures in `src/simulator/conftest.py`: sample BalloonConfig, sample TelemetryPayload, sample FlightState, sample WindLayer list, sample FleetConfig with 3 balloons
- [ ] T011 Write model validation tests in `src/simulator/test_models.py`: TelemetryPayload rejects out-of-bound latitude/longitude, rejects propane outside 0-100, rejects negative altitude, enforces cross-field validation (landed→altitude=0, propane=0→landed), FlightPhase enum membership, BalloonConfig rejects empty balloon_id/name, validates launch_site enum

**Checkpoint**: Foundation ready — all models validated, config loading works, publisher abstraction defined.

---

## Phase 3: User Story 1 — Console Telemetry for Local Development (Priority: P1) 🎯 MVP

**Goal**: A developer runs the simulator locally without cloud credentials. It generates telemetry for 3 balloons flying over the Loire Valley and prints JSON to stdout every 5 seconds.

**Independent Test**: Run `python -m simulator.main` with no SKYNAV_EVENTHUB_CONNECTION_STRING set. Verify JSON records print to stdout every ~5s for 3 balloons with all 14 required fields, smooth GPS movement within Loire Valley bounds, and flight phase transitions.

### Tests for User Story 1

> **Write these tests FIRST — ensure they FAIL before implementation (TDD red)**

- [ ] T012 [P] [US1] Write wind model tests in `src/simulator/test_wind.py`: test wind lookup returns different values at different altitudes, test wind stays within valid ranges (speed ≥ 0, direction 0–360)
- [ ] T013 [P] [US1] Write trajectory tests in `src/simulator/test_trajectory.py`: test waypoints are within Loire Valley bounds (lat 47.0–47.5, lon 0.5–1.5), test consecutive positions are within 500m of each other (no teleportation), test trajectory starts from launch site coordinates
- [ ] T014 [P] [US1] Write balloon engine tests in `src/simulator/test_balloon.py`: test flight phase transitions (preflight→ascending→cruising→descending→landed), test altitude increases during ascending and decreases during descending, test balloon starts in preflight phase, test TelemetryPayload generation from FlightState
- [ ] T015 [P] [US1] Write console publisher test in `src/simulator/test_publisher.py`: test ConsolePublisher writes valid JSON to stdout, test output contains all 14 required telemetry fields

### Implementation for User Story 1

> **Implement until tests PASS (TDD green)**

- [ ] T016 [P] [US1] Implement basic wind model in `src/simulator/wind.py`: define 4 altitude bands (0–200m, 200–500m, 500–1000m, 1000m+) with distinct base speeds and directions, lookup function that returns wind for a given altitude, add small random gust variation per tick per research R3
- [ ] T017 [P] [US1] Implement trajectory generator in `src/simulator/trajectory.py`: define 5–8 real waypoints per launch site along Loire river valley, linear interpolation between waypoints with wind drift perturbation, boundary clamping to operational area (lat 47.0–47.5, lon 0.5–1.5) per research R4
- [ ] T018 [P] [US1] Implement ConsolePublisher in `src/simulator/publisher.py`: serialize TelemetryPayload via `model_dump_json()`, print one JSON line per record to stdout per research R6
- [ ] T019 [US1] Implement balloon simulation engine in `src/simulator/balloon.py`: finite state machine for 5 flight phases with transition rules (preflight 30–60s warmup → ascending until target altitude → cruising for duration → descending to ground → landed) per research R5, altitude update per tick (gradual, max 1500m AGL), heading/speed derived from wind at current altitude, generate TelemetryPayload from current FlightState
- [ ] T020 [US1] Create main entry point in `src/simulator/main.py`: parse config via config.py, instantiate 3 default balloons, run asyncio event loop emitting telemetry every 5 seconds (FR-011), select publisher based on config (console mode when no connection string per FR-013), terminate when all balloons reach landed phase

**Checkpoint**: Console mode MVP complete — `python -m simulator.main` produces valid telemetry JSON to stdout.

---

## Phase 4: User Story 2 — Configurable Balloon Fleet (Priority: P1)

**Goal**: An operator configures the fleet size (1–N), each balloon with unique French identity and Loire Valley launch site. Fleet is defined in YAML and overridable via env vars.

**Independent Test**: Set `SKYNAV_FLEET_SIZE=5` and run the simulator. Verify 5 balloons are created with unique IDs, distinct French names, and valid launch site assignments.

### Implementation for User Story 2

- [ ] T021 [US2] Extend config loader in `src/simulator/config.py` to support SKYNAV_FLEET_SIZE override: when set, dynamically generate N BalloonConfig entries beyond what fleet.yaml defines (auto-generate IDs like B-004, B-005, assign French names from a pool, round-robin launch sites)
- [ ] T022 [US2] Add fleet validation in `src/simulator/config.py`: reject fleet size ≤ 0 with clear error, ensure all balloon_ids are unique, validate launch_site values match the 3 designated sites, ensure min 1 passenger and positive propane capacity per BalloonConfig constraints
- [ ] T023 [US2] Update `src/simulator/main.py` to instantiate N balloons from FleetConfig: create one FlightState per BalloonConfig, initialize each balloon at its assigned launch site coordinates, log fleet composition at startup

**Checkpoint**: Fleet configuration works — variable-size fleet with unique identities launches correctly.

---

## Phase 5: User Story 3 — Realistic Wind and Propane Physics (Priority: P2)

**Goal**: Wind varies by altitude layer enabling implicit steering. Propane consumption tracks burner usage. Low propane forces descent.

**Independent Test**: Run a single balloon through a complete flight. Verify wind speed/direction differ between 200m and 800m. Verify propane decreases during ascent, stays stable during descent. Verify propane < 20% triggers descending phase.

### Tests for User Story 3

> **Write these tests FIRST — ensure they FAIL before implementation (TDD red)**

- [ ] T024 [P] [US3] Write enhanced wind tests in `src/simulator/test_wind.py`: test wind at 200m differs from wind at 800m (FR-007), test gust variations over multiple ticks are non-constant, test interpolation between adjacent layers produces smooth transitions
- [ ] T025 [P] [US3] Write propane physics tests in `src/simulator/test_balloon.py`: test propane decreases during ascending phase (FR-008), test propane stays constant or decreases slowly during cruising, test propane < 20% triggers transition to descending (FR-009), test propane never goes below 0% or above 100% (SC-005)

### Implementation for User Story 3

- [ ] T026 [US3] Enhance wind model in `src/simulator/wind.py`: implement 4 altitude bands per research R3 with distinct wind vectors, add Perlin-noise-like gust variation per tick, add smooth interpolation between adjacent layers during altitude transitions, ensure cumulative drift over time (not reset each tick)
- [ ] T027 [US3] Implement propane consumption and temperature model in `src/simulator/balloon.py`: burn rate proportional to ascent rate and burner intensity (FR-008), idle/minimal consumption during cruise and descent, propane boundary clamp to [0, 100], propane < 20% triggers transition to descending from any active phase (FR-009), altitude-based temperature lapse rate (~6.5°C per 1000m)

**Checkpoint**: Physics model complete — altitude, wind, propane, and temperature produce realistic, differentiable telemetry patterns.

---

## Phase 6: User Story 4 — Azure Event Hubs Streaming (Priority: P2)

**Goal**: With a valid connection string, telemetry streams as batched JSON to Event Hubs with balloon_id partition keys. Failures are handled gracefully.

**Independent Test**: Set SKYNAV_EVENTHUB_CONNECTION_STRING with a valid connection string. Run the simulator and verify messages arrive in the Event Hub (Azure Portal metrics). Stop gracefully and verify clean shutdown.

### Tests for User Story 4

- [ ] T028 [P] [US4] Write EventHubPublisher tests in `src/simulator/test_publisher.py`: test batch creation with balloon_id partition key using mocked azure-eventhub client, test error handling logs and continues on EventHubError, test exponential backoff timing (1s, 2s, 4s, max 30s), test graceful close calls client close

### Implementation for User Story 4

- [ ] T029 [US4] Implement EventHubPublisher in `src/simulator/publisher.py`: use `azure.eventhub.aio.EventHubProducerClient` with async context manager, create batches per balloon using `create_batch(partition_key=balloon_id)`, serialize payload via `model_dump_json()` and wrap in `EventData` per research R1
- [ ] T030 [US4] Add error handling with exponential backoff in `src/simulator/publisher.py`: catch `EventHubError` and `ConnectionError`, log error with balloon context, continue telemetry generation for all balloons (FR-017), implement exponential backoff (1s base, 2x multiplier, 30s max) per research R8
- [ ] T031 [US4] Add graceful shutdown and fallback in `src/simulator/main.py` and `src/simulator/config.py`: handle SIGINT/SIGTERM to cleanly close Event Hub connection, detect invalid/malformed connection string at startup and fall back to console mode with warning log

**Checkpoint**: Event Hubs integration complete — streaming works with graceful failure handling.

---

## Phase 7: User Story 5 — Flight Scenarios (Priority: P3)

**Goal**: Three predefined scenarios (normal, strong_wind, emergency) produce distinct telemetry patterns for testing downstream Activator alerts and AI agent responses.

**Independent Test**: Run each scenario independently via `SKYNAV_SCENARIO=normal|strong_wind|emergency`. Verify normal completes calmly, strong_wind produces gusts > 25 km/h, and emergency shows rapid propane drop to emergency landing.

### Implementation for User Story 5

- [ ] T032 [US5] Create scenario presets in `src/simulator/scenarios.py`: define ScenarioConfig for "normal" (wind < 20 km/h, propane_burn_multiplier=1.0, cruise 300–600m), "strong_wind" (gusts > 25 km/h, direction variability, propane_burn_multiplier=1.3, cruise 200–400m), "emergency" (emergency_propane_drop=True, rapid propane loss from >50% to <10%, propane_burn_multiplier=2.5) with appropriate WindLayer lists per research R3
- [ ] T033 [US5] Implement emergency propane drop and strong wind gust logic in `src/simulator/scenarios.py`: emergency scenario triggers rapid propane drain on a random balloon after cruise starts, strong wind scenario injects gust events exceeding 25 km/h with direction shifts, apply scenario's propane_burn_multiplier to balloon engine consumption
- [ ] T034 [US5] Wire scenario selection in `src/simulator/config.py` and `src/simulator/main.py`: load ScenarioConfig based on SKYNAV_SCENARIO env var (default "normal"), pass scenario wind layers and multipliers to wind model and balloon engine, validate scenario name against allowed values

**Checkpoint**: All 3 scenarios produce distinguishable telemetry patterns (SC-009).

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Edge cases, validation, and final verification across all user stories.

- [ ] T035 [P] Add edge case handling across codebase: propane=0 forces landed phase in `src/simulator/balloon.py`, GPS boundary clamping when wind drifts balloon outside Loire Valley in `src/simulator/trajectory.py`, fleet size 0 or negative rejection with clear error in `src/simulator/config.py`, long simulation auto-termination when all balloons land in `src/simulator/main.py`
- [ ] T036 [P] Validate quickstart.md instructions end-to-end: run setup steps on clean environment, verify console mode produces output within 30 seconds (SC-007), verify all env var overrides work as documented
- [ ] T037 Run full simulation validation against success criteria: verify 5-second interval with <500ms jitter (SC-001), verify 100% schema-valid records (SC-002), verify GPS continuity <500m between ticks (SC-003), verify complete flight lifecycle per balloon (SC-004), verify propane monotonic decrease (SC-005), verify altitude-dependent wind variation (SC-006)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 — **BLOCKS all user stories**
- **US1 (Phase 3)**: Depends on Phase 2 — **MVP delivery target**
- **US2 (Phase 4)**: Depends on Phase 2 + Phase 3 (extends main.py and config.py)
- **US3 (Phase 5)**: Depends on Phase 2 + Phase 3 (enhances wind.py and balloon.py)
- **US4 (Phase 6)**: Depends on Phase 2 + Phase 3 (adds publisher implementation)
- **US5 (Phase 7)**: Depends on Phase 2 + Phase 3 + Phase 5 (uses enhanced wind/propane models)
- **Polish (Phase 8)**: Depends on all desired user stories being complete

### User Story Dependencies

- **US1 (P1)**: Independent after Phase 2 — no other story dependencies
- **US2 (P1)**: Depends on US1 (extends main.py fleet instantiation)
- **US3 (P2)**: Depends on US1 (enhances existing wind.py and balloon.py)
- **US4 (P2)**: Depends on US1 (adds EventHubPublisher alongside ConsolePublisher)
- **US5 (P3)**: Depends on US1 + US3 (scenarios require enhanced wind and propane models)

### Parallel Opportunities After Phase 2

```
Phase 2 complete
       │
       ▼
   ┌── US1 (Phase 3) ──┐
   │        │           │
   │        ▼           │
   │   ┌── US2 ──┐     │
   │   │         │     │
   │   ▼         ▼     ▼
   │  US3 ◄──── US4 can run in parallel with US3
   │   │
   │   ▼
   │  US5
   │   │
   ▼   ▼
  Polish (Phase 8)
```

### Within Each User Story

1. Tests written FIRST and verified to FAIL (TDD red)
2. Models and data structures before engine logic
3. Engine logic before publishers and entry points
4. Core implementation before integration wiring
5. Story checkpoint verified before moving to next priority

---

## Parallel Execution Examples

### Phase 2: Foundational

```
Sequential: T005 → T006
Parallel after T006: T007 ∥ T008 ∥ T010
Sequential after T006: T009 (uses models)
Sequential after T009: T011 (tests need config + models)
```

### Phase 3: User Story 1

```
Parallel tests (TDD red): T012 ∥ T013 ∥ T014 ∥ T015
Parallel implementations (TDD green): T016 ∥ T017 ∥ T018
Sequential: T019 (balloon engine depends on T016 wind + T017 trajectory)
Sequential: T020 (main.py depends on T018 publisher + T019 engine)
```

### Phase 5: User Story 3

```
Parallel tests (TDD red): T024 ∥ T025
Sequential: T026 (wind enhancement) → T027 (propane/temperature)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001–T004)
2. Complete Phase 2: Foundational (T005–T011) — **CRITICAL: blocks everything**
3. Complete Phase 3: User Story 1 (T012–T020)
4. **STOP and VALIDATE**: Run `python -m simulator.main` → verify JSON to stdout, 3 balloons, 5s interval
5. MVP is deployable — a developer can generate telemetry locally

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. **US1 → Console telemetry MVP** (can demo immediately)
3. **US2 → Configurable fleet** (demo with 5+ balloons)
4. **US3 → Realistic physics** (meaningful data for KQL/AI)
5. **US4 → Event Hubs streaming** (feeds Fabric pipeline)
6. **US5 → Flight scenarios** (Activator alert testing)
7. Polish → Production-quality validation

### Suggested MVP Scope

**US1 alone** (Phases 1–3, tasks T001–T020) delivers a working console simulator that prints realistic balloon telemetry. This is sufficient for:
- Local development and debugging
- Validating the telemetry data contract
- Demonstrating balloon flight simulation
- Feeding mock data to downstream MCP tools for development

---

## Notes

- All models in a single `src/simulator/models.py` per plan.md structure
- Tests co-located in `src/simulator/test_*.py` per Constitution Principle IV
- All config via `SKYNAV_*` env vars per Constitution Principle II — no hardcoded secrets
- Field names in TelemetryPayload MUST match Eventhouse `balloon_telemetry` columns exactly (Constitution Principle III)
- `model_dump_json()` for all JSON serialization — no manual dict construction
- Commit after each task or logical group for clean git history
