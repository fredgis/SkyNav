# Research: IoT Telemetry Simulator

**Feature**: 001-iot-telemetry-simulator  
**Date**: 2026-03-05  
**Purpose**: Resolve all technical unknowns before implementation

## R1: Async Event Hubs Producer Pattern

**Question**: What is the correct async pattern for `azure-eventhub` batch sending with partition keys?

**Decision**: Use `azure.eventhub.aio.EventHubProducerClient` with `async with` context manager. Create batches per-balloon using `create_batch(partition_key=balloon_id)`, serialize via `model_dump_json()`, wrap in `EventData`.

**Rationale**: The async producer avoids blocking the asyncio event loop during I/O. Partition key ensures ordered per-balloon processing downstream in Eventhouse. Batch API is the recommended pattern for throughput and transactional reliability.

**Alternatives considered**:
- Synchronous `EventHubProducerClient` — rejected (violates Constitution Principle VII: Async-First)
- Individual `send_event()` calls — rejected (no batching = higher latency and cost)
- Kafka producer — rejected (adds dependency; `azure-eventhub` is the canonical SDK)

## R2: Pydantic v2 Frozen Models for Telemetry

**Question**: Should telemetry records be mutable or immutable?

**Decision**: Use `ConfigDict(frozen=True)` on all telemetry payload models. Balloon state models (`FlightState`) remain mutable since they track evolving simulation state.

**Rationale**: Immutable telemetry prevents accidental mutation between creation and serialization/sending. Mutable state models are needed for the simulation engine to update position, altitude, propane, etc. each tick.

**Alternatives considered**:
- All models mutable — rejected (risk of mutation bugs in publisher pipeline)
- Dataclasses instead of Pydantic — rejected (Constitution mandates Pydantic v2; loses validation)
- Named tuples — rejected (no validation, poor JSON serialization)

## R3: Wind Model Architecture

**Question**: How to model altitude-dependent wind that creates meaningful flight dynamics?

**Decision**: Layered wind model with 4 altitude bands (0–200m, 200–500m, 500–1000m, 1000m+). Each layer defines a base wind vector (speed + direction). Gusts are modeled as Perlin-noise-like variation applied per tick. Balloons interpolate between adjacent layers during altitude transitions.

**Rationale**: Real hot air balloon navigation works by ascending/descending to catch different wind layers. 4 bands provide enough variation for distinct steering without over-complexity. Smooth interpolation between layers prevents discontinuous jumps in reported wind data.

**Alternatives considered**:
- Single global wind — rejected (no altitude-dependent steering; FR-007 requires layer variation)
- Per-meter wind field — rejected (over-engineered; 4 bands sufficient for demo)
- External weather API — rejected (adds latency, network dependency; simulator must work offline)

## R4: GPS Trajectory Generation

**Question**: How to generate realistic Loire Valley trajectories?

**Decision**: Define real waypoints for each launch site (Amboise, Chenonceau, Chaumont-sur-Loire) with 5–8 intermediate points along typical flight paths. Interpolate between waypoints using linear interpolation with wind-induced drift applied as a perturbation vector. Clamp all coordinates to the operational area (lat 47.0–47.5, lon 0.5–1.5).

**Rationale**: Pre-defined waypoints based on real geography ensure trajectories follow the Loire river valley. Wind drift adds realism without requiring a full physics engine. Boundary clamping satisfies FR-003 (Loire Valley containment).

**Alternatives considered**:
- Pure random walk — rejected (unrealistic; balloons would wander randomly)
- Bezier curves — rejected (more complex, harder to apply wind drift)
- External mapping API — rejected (offline requirement; adds latency)

## R5: Flight Phase State Machine

**Question**: How to model flight phase transitions?

**Decision**: Finite state machine with 5 states: `preflight → ascending → cruising → descending → landed`. Transitions triggered by altitude thresholds, propane levels, and elapsed time. State machine is per-balloon, managed in `FlightState`.

**Rationale**: State machine makes phase transitions explicit and testable. Each state defines its own physics (burn rate, vertical speed, drift behavior). Propane-triggered descent (< 20% → descending) satisfies FR-009.

**Transition rules**:
- `preflight → ascending`: After warmup duration (30–60s)
- `ascending → cruising`: When target altitude reached (300–800m depending on scenario)
- `cruising → descending`: After cruise duration OR propane < 20%
- `descending → landed`: When altitude ≤ 0m (clamped to 0)
- Any state → `descending`: If propane < critical threshold (emergency)

**Alternatives considered**:
- Continuous altitude function without states — rejected (harder to test, no explicit phase labels for telemetry)
- More granular states (e.g., "leveling", "hovering") — rejected (5 states sufficient for spec requirements)

## R6: Publisher Abstraction

**Question**: How to support both Event Hub and console output without code duplication?

**Decision**: Abstract base class `Publisher` with `async def publish(records: list[TelemetryPayload])` method. Two implementations: `EventHubPublisher` (async batch send) and `ConsolePublisher` (JSON to stdout). Factory selection based on `SKYNAV_EVENTHUB_CONNECTION_STRING` presence.

**Rationale**: Strategy pattern cleanly separates telemetry generation from delivery. Console mode enables local development without Azure credentials (SC-007). Factory keeps main.py simple.

**Alternatives considered**:
- If/else in main loop — rejected (violates single responsibility; hard to test)
- Plugin system — rejected (over-engineered for 2 publishers)
- Logging framework as transport — rejected (stdout logging != structured JSON output)

## R7: YAML Fleet Configuration

**Question**: What configuration format for balloon fleet definitions?

**Decision**: YAML file at `config/fleet.yaml` with balloon definitions (id, name, envelope type, max passengers, propane capacity, launch site). Loaded at startup, validated by Pydantic `FleetConfig` model. Environment variables (via pydantic-settings) override YAML values.

**Rationale**: YAML is human-readable and easy to edit for demo scenarios. Pydantic validation catches configuration errors at startup. Env var overrides enable CI/CD flexibility.

**Alternatives considered**:
- JSON config — rejected (less readable for humans; no comments)
- TOML — rejected (PyYAML is more widely used; YAML supports complex nested structures better)
- CLI arguments only — rejected (fleet definitions with N balloons are unwieldy as CLI args)

## R8: Error Handling for Event Hub Failures

**Question**: How to handle transient Event Hub connection failures?

**Decision**: Catch `EventHubError` and `ConnectionError` in the publisher. Log the error with balloon context. Continue generating telemetry for all balloons — do not crash. Implement exponential backoff (1s, 2s, 4s, max 30s) for reconnection attempts.

**Rationale**: FR-017 requires graceful failure handling. Other balloons must not be affected by one publisher failure. Exponential backoff prevents thundering herd on recovery.

**Alternatives considered**:
- Crash on first error — rejected (FR-017 explicitly forbids this)
- Queue to disk on failure — rejected (no database/storage requirement; adds complexity)
- Retry every tick — rejected (could overwhelm recovering Event Hub)
