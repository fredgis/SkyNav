# Feature Specification: Activator/Reflex Real-Time Alert Rules with Infrastructure Provisioning

**Feature Branch**: `003-activator-rules`  
**Created**: 2026-03-16  
**Status**: Draft  
**Input**: User description: "Configure 5 Activator/Reflex rules in Microsoft Fabric RTI for SkyNav, INCLUDING the infrastructure setup of each rule. Rules: Strong Wind, Low Propane, Restricted Zone Approach, Rapid Descent, Low Battery. Infrastructure provisioning tasks are first-class deliverables."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Activator Infrastructure Provisioning (Priority: P1)

A platform engineer provisions the foundational Activator/Reflex infrastructure in the Fabric "skynav" workspace. They create a data source connection from the Activator to the Eventhouse `balloon_telemetry` table, set up the Microsoft Teams webhook connector for alert notifications, configure the Power BI streaming dataset destination for fuel monitoring alerts, and register the HTTP webhook endpoint for the SkyNav Agent integration. Each destination is wired using `SKYNAV_*` environment variables — no hardcoded secrets. All provisioning steps are executable via Fabric REST APIs or documented portal steps.

**Why this priority**: Without the infrastructure layer — data source connection, Teams connector, Power BI destination, webhook endpoint — no rules can fire. The infrastructure is the foundation all 5 rules depend on. Provisioning it first unblocks parallel rule creation.

**Independent Test**: After provisioning, verify the data source connection streams live data from `balloon_telemetry`, the Teams webhook responds to a test POST, the Power BI streaming dataset accepts a test row, and the SkyNav Agent endpoint returns a 200 on a test ping. All connection strings are sourced from environment variables.

**Acceptance Scenarios**:

1. **Given** the Fabric "skynav" workspace exists and the Eventhouse `balloon_telemetry` table is operational (from spec 002), **When** the Activator data source connection is created, **Then** Activator can read live telemetry records from the Eventhouse table.
2. **Given** the `SKYNAV_TEAMS_WEBHOOK_URL` environment variable is set, **When** the Teams webhook connector is configured in the Activator infrastructure, **Then** a test Adaptive Card can be posted to the configured Teams channel and is received within 10 seconds.
3. **Given** the `SKYNAV_POWERBI_STREAMING_URL` environment variable is set, **When** the Power BI streaming dataset destination is configured, **Then** a test data row can be pushed to the dataset and is visible in Power BI within 10 seconds.
4. **Given** the `SKYNAV_AGENT_WEBHOOK_URL` environment variable is set, **When** the HTTP webhook endpoint is configured for the SkyNav Agent, **Then** a test POST with a JSON payload receives a 200 response.
5. **Given** all infrastructure components are provisioned, **When** an operator inspects the Fabric workspace, **Then** each Activator rule, data source, and destination is visible and in a healthy/active state.

---

### User Story 2 — Rapid Descent Critical Alert Rule (Priority: P1)

A platform engineer creates the "Rapid Descent" Activator rule in the Fabric "skynav" workspace. The rule monitors the `balloon_telemetry` table using a KQL condition that computes vertical speed from consecutive altitude_m readings and triggers when vertical_speed < -3 m/s is sustained for 15 seconds. On trigger, it sends a critical-priority Adaptive Card to the Teams operations channel. The alert payload is enriched by Fabric IQ with balloon details (model, registration, last inspection date). The KQL condition is version-controlled as a `.kql` file in the repository. The rule is tested with simulated telemetry data.

**Why this priority**: Rapid descent is the most immediately life-threatening condition. A balloon in free fall requires emergency response within seconds. This rule must be the first operational safety alert.

**Independent Test**: Create the Activator rule via Fabric REST API or portal. Use the IoT simulator to generate telemetry with altitude decreasing at >3 m/s for 15+ seconds. Verify a critical-priority Teams Adaptive Card arrives within 30 seconds containing balloon_id, descent rate, altitude, GPS coordinates, and IQ-enriched balloon model and last inspection date.

**Acceptance Scenarios**:

1. **Given** the Activator infrastructure from US-1 is provisioned, **When** the "Rapid Descent" rule is created in the Fabric workspace with the KQL condition file, **Then** the rule is active and monitoring `balloon_telemetry`.
2. **Given** a balloon's altitude decreases by more than 3 m/s sustained for 15 seconds (computed from altitude_m delta across consecutive records divided by time delta), **When** the Activator rule evaluates, **Then** a critical-priority Teams Adaptive Card is sent.
3. **Given** a rapid descent alert fires, **When** the notification is delivered, **Then** it includes: balloon_id, current altitude, descent rate, GPS coordinates, and IQ-enriched data — balloon model, registration number, and last inspection date.
4. **Given** a balloon descends at 2.5 m/s (below the 3 m/s threshold), **When** the rule evaluates, **Then** no alert is triggered.
5. **Given** a balloon descends at 4 m/s for only 10 seconds then levels off, **When** the rule evaluates, **Then** no alert is triggered (sustained duration not met).
6. **Given** a rapid descent alert has already fired for a balloon, **When** the descent condition persists, **Then** no duplicate alert is sent within the suppression window.
7. **Given** the KQL condition file is committed to the repository, **When** an operator reviews the rule definition, **Then** the repo file matches the condition deployed in the Activator rule.

---

### User Story 3 — Strong Wind Alert Rule (Priority: P1)

A platform engineer creates the "Strong Wind" Activator rule in the Fabric "skynav" workspace. The rule monitors `balloon_telemetry` using a KQL condition that triggers when `wind_speed_kmh > 25` is sustained for 30 seconds. On trigger, it sends a Teams notification to the pilot and dispatch. The alert payload is enriched by Fabric IQ with pilot name and flight number. The KQL condition is version-controlled as a `.kql` file. The rule is tested with simulated telemetry data.

**Why this priority**: Strong winds are the leading cause of balloon incidents. Pilots need immediate awareness when wind conditions exceed safe operating limits, and dispatch needs to know which pilot is affected to coordinate response.

**Independent Test**: Create the Activator rule. Use the IoT simulator to generate telemetry with wind_speed_kmh > 25 for 30+ consecutive seconds. Verify a Teams notification arrives containing pilot name, flight number, wind speed, and balloon position.

**Acceptance Scenarios**:

1. **Given** the Activator infrastructure from US-1 is provisioned, **When** the "Strong Wind" rule is created with the KQL condition file, **Then** the rule is active and monitoring `balloon_telemetry`.
2. **Given** a balloon reports `wind_speed_kmh > 25` sustained for 30 seconds, **When** the Activator rule evaluates, **Then** a Teams notification is sent to the pilot and dispatch.
3. **Given** a strong wind alert fires, **When** the notification is delivered, **Then** it includes: balloon_id, wind speed, wind direction, GPS coordinates, and IQ-enriched data — pilot name and flight number.
4. **Given** `wind_speed_kmh` is 24 km/h (below threshold), **When** the rule evaluates, **Then** no alert is triggered.
5. **Given** `wind_speed_kmh` spikes to 28 km/h for only 20 seconds then drops, **When** the rule evaluates, **Then** no alert is triggered (sustained duration not met).
6. **Given** a strong wind alert has already fired for a balloon, **When** the wind condition persists, **Then** no duplicate alert is sent within the suppression window.

---

### User Story 4 — Restricted Zone Approach Warning Rule (Priority: P2)

A platform engineer creates the "Restricted Zone Approach" Activator rule in the Fabric "skynav" workspace. The rule monitors `balloon_telemetry` using a KQL condition that computes geo-distance between the balloon's GPS position and RestrictedZone boundaries, triggering when distance < 2 km. On trigger, it sends a webhook POST to the SkyNav Agent endpoint for automated rerouting. The alert payload is enriched by Fabric IQ with zone details — type, ceiling altitude, and controlling authority. The KQL condition is version-controlled as a `.kql` file. The rule is tested with simulated telemetry data near known restricted zones.

**Why this priority**: Entering restricted airspace is a regulatory violation with legal and safety consequences. A 2 km buffer gives pilots time to alter course. The webhook to the SkyNav Agent enables automated reroute suggestions.

**Independent Test**: Create the Activator rule. Use the IoT simulator to generate telemetry with GPS coordinates within 2 km of a known restricted zone. Verify a webhook POST is sent to the SkyNav Agent endpoint containing zone_id, distance, zone type, ceiling, authority, and balloon position.

**Acceptance Scenarios**:

1. **Given** the Activator infrastructure from US-1 is provisioned, **When** the "Restricted Zone Approach" rule is created with the KQL condition file, **Then** the rule is active and monitoring `balloon_telemetry`.
2. **Given** a balloon's GPS position is within 2 km of a restricted zone boundary, **When** the Activator rule evaluates, **Then** a webhook POST is sent to the SkyNav Agent endpoint at `SKYNAV_AGENT_WEBHOOK_URL`.
3. **Given** a restricted zone approach alert fires, **When** the webhook payload is delivered, **Then** it includes: zone_id, distance_km, balloon_id, balloon GPS coordinates, and IQ-enriched data — zone type, ceiling altitude, and controlling authority.
4. **Given** a balloon is 3 km from the nearest restricted zone, **When** the rule evaluates, **Then** no alert is triggered.
5. **Given** a restricted zone is outside its active period, **When** a balloon approaches within 2 km during an inactive period, **Then** no alert is triggered.
6. **Given** a balloon is within 2 km of two different restricted zones simultaneously, **When** the rule evaluates, **Then** separate alerts are sent for each zone.

---

### User Story 5 — Low Propane Warning Rule (Priority: P2)

A platform engineer creates the "Low Propane" Activator rule in the Fabric "skynav" workspace. The rule monitors `balloon_telemetry` using a KQL condition that triggers when `propane_level_pct < 20`. On trigger, it sends a Power BI alert and a "landing recommended" notification. The alert payload is enriched by Fabric IQ with nearby landing sites — name, coordinates, and available facilities. The KQL condition is version-controlled as a `.kql` file. The rule is tested with simulated telemetry data.

**Why this priority**: Low propane directly limits remaining flight time. Providing operators with nearby landing options enables safe, planned landings rather than emergency descents. The Power BI destination enables visual fleet-wide fuel monitoring.

**Independent Test**: Create the Activator rule. Use the IoT simulator to generate telemetry with propane_level_pct at 18%. Verify a Power BI alert is raised showing propane percentage, balloon_id, and the nearest landing sites with coordinates and distances.

**Acceptance Scenarios**:

1. **Given** the Activator infrastructure from US-1 is provisioned, **When** the "Low Propane" rule is created with the KQL condition file, **Then** the rule is active and monitoring `balloon_telemetry`.
2. **Given** a balloon's `propane_level_pct` drops below 20%, **When** the Activator rule evaluates, **Then** a Power BI alert is raised AND a "landing recommended" notification is sent.
3. **Given** a low propane alert fires, **When** the alert data is delivered, **Then** it includes: balloon_id, propane_level_pct, and IQ-enriched data — the nearest landing sites with name, coordinates, and facilities.
4. **Given** `propane_level_pct` is 21% (above threshold), **When** the rule evaluates, **Then** no alert is triggered.
5. **Given** a low propane alert has already fired for a balloon, **When** propane continues to drop, **Then** no duplicate alert is sent within the suppression window.
6. **Given** propane drops below 20% while the balloon is in "landed" flight phase, **When** the rule evaluates, **Then** the rule still fires — propane level is relevant for pre-flight planning.

---

### User Story 6 — Low Battery Maintenance Notification Rule (Priority: P3)

A platform engineer creates the "Low Battery" Activator rule in the Fabric "skynav" workspace. The rule monitors `balloon_telemetry` using a KQL condition that triggers when `battery_pct < 15`. On trigger, it sends a ground maintenance notification. The alert payload is enriched by Fabric IQ with the balloon's maintenance history — last service date, total flight hours, and pending maintenance items. The KQL condition is version-controlled as a `.kql` file. The `battery_pct` field requires a schema extension to the telemetry pipeline (field 15). The rule gracefully skips records missing the `battery_pct` field for backward compatibility. The rule is tested with simulated telemetry data.

**Why this priority**: Battery level is a maintenance concern rather than an immediate flight safety issue. The balloon can still fly safely with low battery, but the telemetry feed may be interrupted. This rule also serves as a schema extension proof-of-concept.

**Independent Test**: Extend the telemetry schema to include `battery_pct`. Create the Activator rule. Simulate telemetry with battery_pct at 12%. Verify a maintenance notification is delivered containing battery percentage, balloon_id, and IQ-enriched maintenance history. Also verify that records without `battery_pct` (pre-extension schema) do not trigger the rule.

**Acceptance Scenarios**:

1. **Given** the Activator infrastructure from US-1 is provisioned, **When** the "Low Battery" rule is created with the KQL condition file, **Then** the rule is active and monitoring `balloon_telemetry`.
2. **Given** a balloon's `battery_pct` drops below 15%, **When** the Activator rule evaluates, **Then** a ground maintenance notification is sent.
3. **Given** a low battery alert fires, **When** the notification is delivered, **Then** it includes: balloon_id, battery_pct, and IQ-enriched data — last service date, total flight hours, and pending maintenance items.
4. **Given** `battery_pct` is 16% (above threshold), **When** the rule evaluates, **Then** no notification is triggered.
5. **Given** the `battery_pct` field is missing from a telemetry record (pre-schema-extension records), **When** the rule evaluates, **Then** the rule skips evaluation gracefully without generating an error alert.
6. **Given** a low battery notification has already been sent for a balloon, **When** battery remains low, **Then** no duplicate notification is sent within the suppression window.

---

### User Story 7 — IQ Ontology Enrichment for All Rules (Priority: P2)

Every Activator rule enriches its alert payload by querying the Fabric IQ ontology before dispatching the notification. The enrichment resolves contextual data from the appropriate entity: Balloon model and inspection history, Pilot name and flight number, Site coordinates and facilities, RestrictedZone type, ceiling, and authority. This enrichment transforms raw telemetry thresholds into actionable operational intelligence. If the IQ ontology is temporarily unavailable, alerts still fire with raw telemetry data and a flag indicating missing enrichment — alerts are never silently dropped.

**Why this priority**: Without IQ enrichment, alerts contain only raw metric values (e.g., "wind = 28 km/h"). With enrichment, alerts become actionable ("Pilot Marie Dupont on flight SN-042 experiencing 28 km/h winds near Amboise"). The enrichment is the differentiating feature that makes these alerts operationally useful.

**Independent Test**: Trigger each of the 5 rules individually. Verify each notification payload contains the correct enriched data from its corresponding IQ ontology entity. Then take the IQ ontology offline and verify all 5 rules still fire with raw telemetry data and a missing-enrichment flag.

**Acceptance Scenarios**:

1. **Given** a Strong Wind alert fires, **When** the notification is composed, **Then** the IQ ontology is queried to resolve pilot name and flight number.
2. **Given** a Low Propane alert fires, **When** the notification is composed, **Then** the IQ ontology is queried with a proximity filter to resolve nearby landing sites.
3. **Given** a Restricted Zone Approach alert fires, **When** the notification is composed, **Then** the IQ ontology is queried to resolve zone type, ceiling altitude, and controlling authority.
4. **Given** a Rapid Descent alert fires, **When** the notification is composed, **Then** the IQ ontology is queried to resolve balloon model, registration, and last inspection date.
5. **Given** a Low Battery alert fires, **When** the notification is composed, **Then** the IQ ontology is queried to resolve balloon maintenance history.
6. **Given** the IQ ontology is temporarily unavailable, **When** any rule fires, **Then** the alert is still dispatched with raw telemetry data and a flag indicating enrichment data is missing — the alert is never silently dropped.

---

### User Story 8 — End-to-End Rule Validation with Simulated Telemetry (Priority: P2)

An operator validates all 5 Activator rules end-to-end by running the IoT simulator with test scenarios designed to trigger each rule. Each test scenario produces specific telemetry patterns (high wind, low propane, near restricted zone, rapid descent, low battery). The operator verifies that each rule fires correctly, enrichment data is present, notifications arrive at the correct destination, and no false positives occur for sub-threshold values. This validation confirms the entire pipeline — from telemetry ingestion through rule evaluation to notification delivery — is operational.

**Why this priority**: Without end-to-end validation using real simulated data, rule correctness is theoretical. This story ensures the deployed rules actually work with the live telemetry pipeline and produces evidence that the system is production-ready.

**Independent Test**: Run the IoT simulator with 5 scenarios (one per rule). Verify each scenario triggers exactly the expected rule, delivers the correct notification to the correct destination, and does not trigger other rules unless their conditions are also met.

**Acceptance Scenarios**:

1. **Given** all 5 rules are deployed and infrastructure is active, **When** the IoT simulator generates a high-wind scenario (wind_speed_kmh > 25 sustained for 30s), **Then** only the Strong Wind rule fires and a Teams notification is received.
2. **Given** the IoT simulator generates a low-propane scenario (propane_level_pct = 15%), **When** the rule evaluates, **Then** only the Low Propane rule fires and a Power BI alert plus "landing recommended" notification is received.
3. **Given** the IoT simulator generates a near-restricted-zone scenario (distance < 2 km), **When** the rule evaluates, **Then** only the Restricted Zone Approach rule fires and a webhook POST is sent to the SkyNav Agent.
4. **Given** the IoT simulator generates a rapid-descent scenario (vertical_speed < -3 m/s sustained 15s), **When** the rule evaluates, **Then** only the Rapid Descent rule fires and a critical Teams notification is received.
5. **Given** the IoT simulator generates a low-battery scenario (battery_pct = 10%), **When** the rule evaluates, **Then** only the Low Battery rule fires and a maintenance notification is received.
6. **Given** the IoT simulator generates a compound scenario (rapid descent PLUS high wind), **When** rules evaluate, **Then** both the Rapid Descent and Strong Wind rules fire independently, each delivering its own notification.

---

### Edge Cases

- What happens when the Eventhouse contains a gap in telemetry data during a sustained-condition evaluation (wind or descent)? The system evaluates sustained duration based on actual timestamps, not record count — a gap exceeding the sustained window resets the duration counter.
- What happens when a balloon triggers two rules simultaneously (e.g., rapid descent during high winds)? Both rules fire independently, each producing its own notification to its designated destination.
- What happens when the IQ ontology returns no matching entity (e.g., an unregistered balloon_id)? The alert still fires with raw telemetry data and a clear indication that enrichment could not be resolved.
- What happens when the webhook endpoint (SkyNav Agent) is unreachable? The system retries delivery according to the configured retry policy and logs failed delivery attempts.
- What happens when propane drops below 20% while the balloon is in "landed" flight phase? The rule still fires — propane level is relevant for pre-flight planning.
- What happens when a restricted zone's active period changes while a balloon is within the proximity threshold? The rule re-evaluates against current active periods on each evaluation cycle.
- What happens when multiple balloons trigger the same rule type simultaneously? Each balloon's alert is processed and dispatched independently without blocking or batching delays.
- What happens when `battery_pct` field is absent from telemetry records (pre-schema-extension records)? The Low Battery rule skips evaluation gracefully without generating false alerts.
- What happens when the Teams webhook URL becomes invalid (rotated or expired)? The system logs the delivery failure and the operator can update the `SKYNAV_TEAMS_WEBHOOK_URL` environment variable without redeploying rules.
- What happens when the Power BI streaming dataset reaches its row limit? Historical rows are evicted per Power BI streaming dataset retention policy; the Activator continues pushing new alerts.

## Requirements *(mandatory)*

### Functional Requirements

#### Infrastructure Provisioning

- **FR-001**: Each of the 5 Activator rules MUST be created as a distinct Activator/Reflex item in the Fabric "skynav" workspace, provisioned via Fabric REST APIs or documented portal steps.
- **FR-002**: A data source connection MUST be configured from the Activator to the Eventhouse `balloon_telemetry` table (dependency: spec 002 Eventhouse must exist).
- **FR-003**: A Microsoft Teams webhook connector MUST be configured as a notification destination, using the `SKYNAV_TEAMS_WEBHOOK_URL` environment variable.
- **FR-004**: A Power BI streaming dataset MUST be configured as an alert destination for the Low Propane rule, using the `SKYNAV_POWERBI_STREAMING_URL` environment variable.
- **FR-005**: An HTTP webhook endpoint MUST be configured for the SkyNav Agent integration, using the `SKYNAV_AGENT_WEBHOOK_URL` environment variable.
- **FR-006**: All connection strings, webhook URLs, and credentials MUST be managed via environment variables with the `SKYNAV_` prefix — no hardcoded secrets in rule definitions or configurations.
- **FR-007**: All provisioning steps MUST be documented as executable tasks (CLI commands, REST API calls, or portal steps with screenshots) that an operator can follow to reproduce the infrastructure.

#### Rule Definitions

- **FR-008**: The Strong Wind rule MUST trigger when `wind_speed_kmh > 25` is sustained for 30 consecutive seconds, computed from telemetry timestamps.
- **FR-009**: The Low Propane rule MUST trigger when `propane_level_pct < 20` on any single telemetry record.
- **FR-010**: The Restricted Zone Approach rule MUST trigger when the computed geo-distance between a balloon's GPS position and the nearest RestrictedZone boundary is less than 2 km.
- **FR-011**: The Rapid Descent rule MUST trigger when vertical speed is below -3 m/s sustained for 15 consecutive seconds, where vertical speed is computed from altitude_m delta between consecutive records divided by time delta.
- **FR-012**: The Low Battery rule MUST trigger when `battery_pct < 15` on any single telemetry record.
- **FR-013**: Each KQL condition MUST be version-controlled as a `.kql` file in the repository, matching the condition deployed in the corresponding Activator rule.

#### Enrichment

- **FR-014**: Each rule MUST enrich its alert payload by querying the Fabric IQ ontology for contextual entity data before dispatching the notification.
- **FR-015**: The Strong Wind rule MUST resolve pilot name and flight number from the IQ ontology.
- **FR-016**: The Low Propane rule MUST resolve nearby landing sites from the IQ Site entity, filtered by geographic proximity.
- **FR-017**: The Restricted Zone Approach rule MUST resolve zone type, ceiling altitude, and controlling authority from the IQ RestrictedZone entity.
- **FR-018**: The Rapid Descent rule MUST resolve balloon model, registration, and last inspection date from the IQ Balloon entity.
- **FR-019**: The Low Battery rule MUST resolve balloon maintenance history (last service date, flight hours, pending items) from the IQ ontology.
- **FR-020**: If the IQ ontology is unavailable during enrichment, the alert MUST still be dispatched with available telemetry data and a missing-enrichment flag — alerts MUST NOT be silently dropped.

#### Notification Delivery

- **FR-021**: The Strong Wind alert MUST be delivered as an Adaptive Card to a Microsoft Teams channel, containing pilot name, flight number, wind speed, wind direction, and balloon position.
- **FR-022**: The Low Propane alert MUST be delivered to a Power BI streaming dataset and include a "landing recommended" notification, containing propane percentage, balloon_id, and nearby landing sites.
- **FR-023**: The Restricted Zone Approach alert MUST be delivered as a webhook POST (JSON payload) to the SkyNav Agent endpoint, containing zone_id, distance_km, zone details, and balloon position.
- **FR-024**: The Rapid Descent alert MUST be delivered as a critical-priority Adaptive Card to a Microsoft Teams channel, containing the full telemetry snapshot and enriched balloon details.
- **FR-025**: The Low Battery alert MUST be delivered as a ground maintenance notification (Teams or email), containing battery_pct, balloon_id, and maintenance history.

#### Operational Behavior

- **FR-026**: All rules MUST include duplicate suppression — the same alert type for the same balloon MUST NOT produce repeated alerts within a configurable suppression window (default: 10 minutes).
- **FR-027**: Sustained-condition rules (Strong Wind, Rapid Descent) MUST evaluate duration based on telemetry record timestamps, not record count. A gap in telemetry data exceeding the sustained duration window MUST reset the duration counter.
- **FR-028**: The Restricted Zone Approach rule MUST NOT trigger for zones outside their active period at the time of evaluation.
- **FR-029**: All rules MUST process alerts for multiple balloons independently — one balloon's alert MUST NOT block or delay another balloon's alert.

#### Schema Extension

- **FR-030**: The telemetry schema MUST be extended with a `battery_pct` field (float, 0–100 range) as field 15, added to the Pydantic model, Eventhouse table schema, and ingestion mapping.
- **FR-031**: The Low Battery rule MUST handle backward compatibility — records without a `battery_pct` field MUST be skipped without error.

### Key Entities

- **Activator Rule**: A real-time monitoring rule in Fabric Activator/Reflex that evaluates a KQL condition against incoming `balloon_telemetry` data. Each rule has: a KQL condition expression, a sustained-duration requirement (optional), an IQ ontology enrichment query, an action destination, and a suppression window. The 5 rules form the complete real-time safety and operations monitoring layer.
- **Enriched Alert**: The output of an Activator rule after IQ ontology enrichment. Contains both the raw telemetry data that triggered the condition and contextual business data resolved from the ontology. This is the data object dispatched to the action destination.
- **Balloon** (IQ Entity): Hot air balloon asset with registration number, model, last inspection date, maintenance history. Used by the Rapid Descent and Low Battery rules.
- **Pilot** (IQ Entity): Flight crew member with name and flight assignment. Linked to active flights. Used by the Strong Wind rule.
- **Flight** (IQ Entity): An active flight record with flight number, departure site, and assigned pilot/balloon. Used to resolve flight number for the Strong Wind rule.
- **Site** (IQ Entity): Launch and landing location with name, GPS coordinates, elevation, and available facilities. Used by the Low Propane rule to identify nearest safe landing options.
- **RestrictedZone** (IQ Entity): Airspace constraint with boundary coordinates, ceiling altitude, type (military, civilian, TFR), controlling authority, and active time periods. Used by the Restricted Zone Approach rule.
- **Action Destination**: The target system that receives an enriched alert — Microsoft Teams (Adaptive Card via webhook), Power BI (streaming dataset), HTTP webhook (JSON POST to SkyNav Agent), or email. Each rule maps to one primary destination.

## Dependencies

- **Feature 002-eventhouse-kql**: Must be deployed first — provides the `balloon_telemetry` Eventhouse table, the Eventstream ingestion pipeline, and the KQL database that Activator rules monitor.
- **IQ Ontology**: The Fabric IQ entities (Balloon, Pilot, Flight, Site, RestrictedZone) and their reference data must be defined and populated before ontology enrichment can function.
- **Schema Extension**: The `battery_pct` field (FR-030) requires coordinated changes to the Pydantic model in the IoT simulator (feature 001) and the Eventhouse table schema (feature 002). This is a cross-feature dependency.
- **Fabric Workspace**: The "skynav" Fabric workspace must exist and the user `flthibau@MngEnvMCAP294737.onmicrosoft.com` must have Contributor or Admin permissions.
- **Destination Systems**: Teams webhook, Power BI workspace, and SkyNav Agent endpoint must be provisioned and accessible before rule activation.

## Assumptions

- The `balloon_telemetry` Eventhouse table is operational and receiving telemetry from the IoT simulator via Eventstream (spec 002 is deployed) before these rules are configured.
- The Fabric IQ ontology is populated with reference data for Balloon, Pilot, Flight, Site, and RestrictedZone entities with sufficient test data to verify enrichment.
- Restricted zone boundaries are defined as geographic polygons with associated altitude limits, type, and active time periods in the IQ ontology.
- Landing sites in the IQ ontology include real Loire Valley coordinates with elevation and facility metadata.
- Telemetry arrives at a regular interval (approximately every 5 seconds per balloon based on the IoT simulator configuration), making sustained-duration calculations reliable.
- The duplicate suppression window defaults to 10 minutes per rule per balloon — sufficient to prevent alert fatigue while not masking genuinely recurring conditions.
- The `battery_pct` field addition is backward compatible — existing telemetry records without this field have a null value and do not trigger the Low Battery rule.
- Adaptive Cards for Teams notifications follow Microsoft Adaptive Card schema version 1.4 or later.
- Fabric Activator/Reflex is available in the tenant and the "skynav" workspace supports Activator items.
- Each Activator rule can be created either via Fabric REST API or the Fabric portal, and both approaches are documented as executable provisioning tasks.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All 5 Activator rules are provisioned and actively monitoring the `balloon_telemetry` table in the Fabric "skynav" workspace, each in a healthy/active state.
- **SC-002**: All infrastructure components (data source connection, Teams webhook, Power BI streaming dataset, SkyNav Agent webhook) are provisioned and verified operational with test payloads.
- **SC-003**: The Rapid Descent rule fires within 30 seconds of a sustained descent exceeding 3 m/s for 15 seconds, delivering a critical-priority Teams Adaptive Card with IQ-enriched balloon details.
- **SC-004**: The Strong Wind rule fires within 30 seconds of wind speed exceeding 25 km/h sustained for 30 seconds, delivering a Teams notification with IQ-enriched pilot name and flight number.
- **SC-005**: The Restricted Zone Approach rule fires within 30 seconds of a balloon entering the 2 km proximity threshold, delivering a webhook POST with IQ-enriched zone details.
- **SC-006**: The Low Propane rule fires within 30 seconds of propane dropping below 20%, delivering a Power BI alert and "landing recommended" notification with IQ-enriched nearby landing sites.
- **SC-007**: The Low Battery rule fires within 30 seconds of battery dropping below 15%, delivering a maintenance notification with IQ-enriched maintenance history — and gracefully skips records missing the `battery_pct` field.
- **SC-008**: Zero duplicate alerts are generated for the same condition on the same balloon within the suppression window across all 5 rules.
- **SC-009**: When the IQ ontology is unavailable, all rules still fire and deliver alerts with raw telemetry data — no alerts are silently dropped.
- **SC-010**: When two or more rules trigger simultaneously for the same balloon, each rule produces its own independent alert without interference.
- **SC-011**: All 5 KQL condition files are committed to the repository and match the conditions deployed in the Activator rules.
- **SC-012**: An operator can provision all infrastructure and configure all 5 rules within 60 minutes following the deployment documentation.
- **SC-013**: Zero hardcoded secrets exist in any rule definition, Adaptive Card template, webhook configuration, or connection setting.
- **SC-014**: The `battery_pct` schema extension is successfully added to the Pydantic model, Eventhouse table, and ingestion mapping, and the IoT simulator emits 15-field records that are correctly ingested.
