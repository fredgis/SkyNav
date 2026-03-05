# Feature Specification: IoT Telemetry Simulator

**Feature Branch**: `001-iot-telemetry-simulator`  
**Created**: 2026-03-05  
**Status**: Draft  
**Input**: User description: "Build a Python IoT simulator that generates realistic hot air balloon telemetry for N configurable balloons flying over the Vallée de la Loire (France), and streams the data as JSON to Azure Event Hubs every 5 seconds."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Console Telemetry for Local Development (Priority: P1)

A developer starts the simulator locally without any cloud credentials. The simulator generates telemetry for 3 balloons flying over the Loire Valley and prints each telemetry JSON record to stdout every 5 seconds. The developer can review the output to verify GPS coordinates, altitude changes, propane levels, and flight phase transitions look realistic.

**Why this priority**: This is the foundation — without working telemetry generation and console output, nothing else can be built or tested. It enables development without Azure dependencies.

**Independent Test**: Run the simulator with no Event Hub connection string set. Observe JSON records printing to stdout every 5 seconds for at least 3 balloons with valid telemetry fields.

**Acceptance Scenarios**:

1. **Given** no `SKYNAV_EVENTHUB_CONNECTION_STRING` environment variable is set, **When** the simulator starts, **Then** it prints JSON telemetry records to stdout every 5 seconds.
2. **Given** the simulator is running in console mode, **When** a telemetry record is printed, **Then** it contains all required fields: balloon_id, timestamp, latitude, longitude, altitude_m, heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg, temperature_c, propane_level_pct, passenger_count, flight_phase, pilot_name.
3. **Given** the simulator is running, **When** multiple cycles elapse, **Then** each balloon's GPS coordinates change smoothly (no teleportation) and remain within the Loire Valley region (lat 47.0–47.5, lon 0.5–1.5).
4. **Given** a balloon is in flight, **When** observing consecutive records, **Then** the altitude follows a realistic pattern: ground → ascending → cruising → descending → landed, with no instantaneous jumps.

---

### User Story 2 — Configurable Balloon Fleet (Priority: P1)

An operator configures the simulator to run with a specific number of balloons (1 to N), each with a unique identity including French name, envelope type, max passenger capacity, and propane capacity. Each balloon launches from a real Loire Valley site (Amboise, Chenonceau, or Chaumont-sur-Loire).

**Why this priority**: Fleet configurability is essential for the hackathon demo — it enables showcasing fleet-scale scenarios and each balloon must have meaningful identity data for the downstream dashboard and AI agent.

**Independent Test**: Start the simulator configured with 5 balloons. Verify each balloon has a unique ID, distinct French name, and launches from one of the designated sites.

**Acceptance Scenarios**:

1. **Given** the fleet is configured with N balloons (default 3), **When** the simulator starts, **Then** exactly N balloons are created, each with a unique balloon_id and French name.
2. **Given** a balloon fleet configuration, **When** inspecting each balloon, **Then** it has an envelope type, max passenger count, and propane capacity defined.
3. **Given** multiple balloons in the fleet, **When** the simulation begins, **Then** each balloon starts from one of the designated launch sites: Amboise (lat ≈ 47.413, lon ≈ 0.985), Chenonceau (lat ≈ 47.325, lon ≈ 1.070), or Chaumont-sur-Loire (lat ≈ 47.479, lon ≈ 1.182).

---

### User Story 3 — Realistic Wind and Propane Physics (Priority: P2)

The simulator models wind that varies by altitude layer, causing balloons to drift in different directions at different heights. Pilots implicitly "steer" by changing altitude to catch different wind layers. Propane consumption tracks with burner usage — ascending burns more propane, and low propane triggers a constraint on remaining flight time.

**Why this priority**: Realistic physics make the telemetry data meaningful for downstream KQL queries, Activator alert rules, and AI agent recommendations. Without it, the data is just random noise.

**Independent Test**: Run a single balloon through a full flight. Verify wind speed/direction differ between 200m and 800m altitude. Verify propane decreases during ascent phases and remains stable during descent. Verify low propane (< 20%) correlates with descent behavior.

**Acceptance Scenarios**:

1. **Given** a balloon at 200m altitude, **When** it rises to 800m, **Then** the reported wind speed and wind direction differ from those at 200m.
2. **Given** a balloon ascending, **When** the burner is active, **Then** propane_level_pct decreases proportionally to the ascent rate and duration.
3. **Given** a balloon with propane_level_pct below 20%, **When** the next telemetry cycle occurs, **Then** the balloon transitions to descending or landed flight phase.
4. **Given** a balloon cruising at stable altitude, **When** observing wind data over time, **Then** wind includes small realistic variations (gusts and direction shifts), not constant values.

---

### User Story 4 — Azure Event Hubs Streaming (Priority: P2)

When configured with an Event Hub connection string, the simulator sends all telemetry as JSON messages to Azure Event Hubs using batched async sending. Each balloon's telemetry is partitioned by balloon_id for ordered downstream processing.

**Why this priority**: Event Hubs streaming is the core integration point with Microsoft Fabric's Event Stream → Eventhouse pipeline. Without it, the simulator cannot feed the platform. Ranked P2 because console mode (P1) must work first.

**Independent Test**: Configure `SKYNAV_EVENTHUB_CONNECTION_STRING` with a valid connection string. Run the simulator and verify messages arrive in the Event Hub (visible in Azure Portal metrics or a consumer).

**Acceptance Scenarios**:

1. **Given** `SKYNAV_EVENTHUB_CONNECTION_STRING` is set with a valid connection string, **When** the simulator starts, **Then** it sends telemetry JSON messages to Event Hubs every 5 seconds.
2. **Given** the simulator is streaming, **When** a batch of telemetry is sent, **Then** each balloon's records are partitioned by balloon_id.
3. **Given** the Event Hub becomes temporarily unreachable, **When** the simulator attempts to send, **Then** it logs the error and continues generating telemetry (does not crash).
4. **Given** the simulator is stopped gracefully, **When** shutdown completes, **Then** the Event Hub connection is cleanly closed with no orphaned resources.

---

### User Story 5 — Flight Scenarios (Priority: P3)

The simulator supports 3 predefined flight scenarios — **normal** (calm conditions), **strong wind** (gusts exceeding 25 km/h with turbulence), and **emergency** (rapid propane loss forcing emergency landing) — allowing operators to select which scenario to run for testing and demo purposes.

**Why this priority**: Scenarios enable targeted testing of downstream Activator alert rules and AI agent responses. They are variations on the core simulation, so they build on P1/P2 functionality.

**Independent Test**: Run each scenario independently. Verify normal flight completes with calm conditions, strong wind scenario produces gusts > 25 km/h, and emergency scenario shows rapid propane decrease leading to emergency landing.

**Acceptance Scenarios**:

1. **Given** the "normal" scenario is selected, **When** the simulation runs, **Then** wind remains below 20 km/h and all balloons complete their flights without incidents.
2. **Given** the "strong wind" scenario is selected, **When** the simulation runs, **Then** at least one balloon experiences wind gusts exceeding 25 km/h with direction variability.
3. **Given** the "emergency" scenario is selected, **When** the simulation runs, **Then** at least one balloon experiences rapid propane loss (drops from > 50% to < 10% within a short period) and transitions to an emergency landing.
4. **Given** a scenario is selected, **When** observing telemetry, **Then** the flight_phase field accurately reflects the scenario conditions (e.g., "descending" during emergency).

---

### Edge Cases

- What happens when propane reaches 0%? Balloon must be in "landed" phase — it cannot remain airborne with no fuel.
- What happens when a balloon drifts outside the Loire Valley bounds? GPS coordinates should be clamped or guided back within the operational area.
- What happens when the Event Hub connection string is invalid or malformed? The simulator should log a clear error at startup and fall back to console mode.
- What happens when the fleet size is configured as 0 or negative? The simulator should reject invalid configuration with a clear validation error.
- What happens during very long simulations (hours)? All balloons should eventually land and the simulator should terminate gracefully when all flights are complete.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST generate telemetry for a configurable number of balloons (default 3, minimum 1).
- **FR-002**: Each balloon MUST have a unique identifier, a French display name, an envelope type, a maximum passenger count, and a propane capacity.
- **FR-003**: System MUST generate GPS coordinates that follow continuous, smooth trajectories within the Loire Valley operational area (latitude 47.0–47.5, longitude 0.5–1.5).
- **FR-004**: Each balloon MUST start from one of the designated launch sites: Amboise, Chenonceau, or Chaumont-sur-Loire.
- **FR-005**: System MUST simulate altitude progression through flight phases: preflight → ascending → cruising → descending → landed.
- **FR-006**: Altitude changes MUST be gradual and physically plausible (no instantaneous jumps), with a maximum altitude of approximately 1500m above ground level.
- **FR-007**: Wind speed and direction MUST vary by altitude layer, with realistic variations including gusts and direction shifts over time.
- **FR-008**: Propane level (0–100%) MUST decrease during burner usage, with consumption rate proportional to burn intensity and ascent rate.
- **FR-009**: Balloons with propane below a critical threshold MUST initiate descent.
- **FR-010**: Each telemetry record MUST include all required fields: balloon_id, timestamp (ISO 8601), latitude, longitude, altitude_m, heading_deg, speed_kmh, wind_speed_kmh, wind_direction_deg, temperature_c, propane_level_pct, passenger_count, flight_phase, pilot_name.
- **FR-011**: Telemetry MUST be emitted every 5 seconds per balloon.
- **FR-012**: When an Event Hub connection string is provided, the system MUST stream telemetry as JSON to Azure Event Hubs using batched async sending with balloon_id as partition key.
- **FR-013**: When no Event Hub connection string is provided, the system MUST print telemetry as JSON to stdout (console mode).
- **FR-014**: System MUST support 3 flight scenarios: normal (calm), strong wind (gusts > 25 km/h), and emergency (rapid propane loss).
- **FR-015**: All data structures MUST be defined as validated schemas ensuring type safety and field constraints (e.g., latitude within ±90°, propane within 0–100%).
- **FR-016**: All configuration MUST be read from environment variables with a `SKYNAV_` prefix, with no hardcoded secrets or connection strings.
- **FR-017**: System MUST handle Event Hub connection failures gracefully — log errors and continue telemetry generation without crashing.

### Key Entities

- **Balloon**: A hot air balloon in the fleet. Attributes: unique ID, French display name, envelope type, max passenger capacity, propane capacity, current propane level, current position (lat/lon/altitude), current flight phase, assigned pilot.
- **Telemetry Record**: A single telemetry data point emitted every 5 seconds per balloon. Contains all sensor readings, position data, and status fields as defined in FR-010.
- **Flight Phase**: The current state of a balloon's flight lifecycle: preflight, ascending, cruising, descending, landed. Transitions are governed by altitude, propane level, and scenario conditions.
- **Wind Layer**: A wind condition at a given altitude band, defined by speed and direction. Multiple layers create the altitude-dependent wind model that balloons navigate through.
- **Flight Scenario**: A predefined set of environmental conditions (normal, strong wind, emergency) that influence wind behavior and equipment reliability during the simulation.
- **Launch Site**: A real geographic location in the Loire Valley from which balloons depart: Amboise, Chenonceau, or Chaumont-sur-Loire.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Simulator generates valid telemetry for all configured balloons at a consistent 5-second interval with less than 500ms jitter.
- **SC-002**: 100% of emitted telemetry records pass schema validation (all required fields present, types correct, values within defined bounds).
- **SC-003**: GPS trajectories exhibit spatial continuity — consecutive position updates for a given balloon are within 500m of each other (no teleportation).
- **SC-004**: Each balloon completes a full flight lifecycle (preflight → ascending → cruising → descending → landed) during a simulation run.
- **SC-005**: Propane level monotonically decreases during active burner phases and never goes below 0% or above 100%.
- **SC-006**: Wind data varies between altitude layers — readings at 200m and 800m show measurably different wind speed and/or direction.
- **SC-007**: In console mode, a developer can start generating telemetry within 30 seconds of cloning the repository (no cloud credentials required).
- **SC-008**: In Event Hub mode, telemetry messages are successfully received by downstream consumers (visible in Event Hub metrics) within 10 seconds of emission.
- **SC-009**: All 3 flight scenarios (normal, strong wind, emergency) produce distinguishable telemetry patterns that downstream alert rules can differentiate.
- **SC-010**: Simulator handles network failures during Event Hub streaming without crashing — error rate does not cause data loss for other balloons.
