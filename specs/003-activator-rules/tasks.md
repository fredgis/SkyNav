# Tasks: Activator/Reflex Rules for Real-Time Balloon Monitoring

**Input**: Design documents from `/specs/003-activator-rules/`
**Prerequisites**: plan.md ✅, spec.md ✅ (8 user stories, 31 FRs), research.md ✅ (R1–R9), data-model.md ✅, contracts/ ✅ (4 contracts), quickstart.md ✅

**Tests**: Not explicitly requested — test tasks limited to schema extension validation only. Infrastructure provisioning and rule validation are verified via portal checks and test payloads per quickstart.md.

**Organization**: Tasks grouped by user story (8 stories: US1 at P1, US2/US3 at P1, US4/US5 at P2, US6 at P3, US7 at P2, US8 at P2). Infrastructure provisioning tasks are FIRST-CLASS deliverables.

**Dependency**: Feature 002-eventhouse-kql must be complete (Eventhouse + `balloon_telemetry` table operational).

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US8)
- All file paths relative to repository root

## Path Conventions

- **Activator rules**: `src/activator/rules/` (KQL condition `.kql` files + rule definition `.json` files)
- **Adaptive Card templates**: `src/activator/templates/` (Teams notification templates)
- **KQL enrichment**: `src/kql/enrichment/` (IQ ontology join queries)
- **KQL schema extension**: `src/kql/schema-extension/` (`battery_pct` DDL scripts)
- **Python simulator**: `src/simulator/` (existing — Feature 001)
- **MCP server types**: `src/mcp-server/src/types.ts` (Zod schema)

---

## Phase 1: Setup (Project Initialization)

**Purpose**: Create directory structure for Activator rule artifacts and environment variable scaffolding.

- [ ] T001 Create directory structure: `src/activator/rules/`, `src/activator/templates/`, `src/kql/enrichment/`, `src/kql/schema-extension/` per plan.md project structure
- [ ] T002 [P] Create `.env.template` file at repository root with all `SKYNAV_*` environment variables required by this feature: `SKYNAV_TEAMS_WEBHOOK_URL`, `SKYNAV_POWERBI_STREAMING_URL`, `SKYNAV_AGENT_WEBHOOK_URL`, `SKYNAV_AGENT_WEBHOOK_TOKEN`, `SKYNAV_SMTP_HOST`, `SKYNAV_SMTP_PORT`, `SKYNAV_SMTP_USERNAME`, `SKYNAV_SMTP_PASSWORD`, `SKYNAV_MAINTENANCE_EMAIL`, `SKYNAV_ALERT_SUPPRESSION_MINUTES=10`, `SKYNAV_FABRIC_WORKSPACE=skynav`, `SKYNAV_EVENTHOUSE_NAME=skynav-eventhouse` — all values blank with descriptive comments, no secrets
- [ ] T003 [P] Create `src/activator/README.md` documenting the Activator configuration approach (portal-first with versioned KQL/JSON as code review artifacts), directory layout, and dependency on Feature 002

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema extension (`battery_pct`) across all layers — required by US6 (Low Battery rule) and cross-layer contract alignment. All rules depend on the enrichment query patterns documented here.

**CRITICAL**: The `battery_pct` schema extension must be complete before the Low Battery rule (US6) can be created. Other rules can proceed in parallel after infrastructure provisioning (US1).

- [ ] T004 Create KQL schema extension script in `src/kql/schema-extension/add-battery-pct.kql`: `.alter-merge table balloon_telemetry (battery_pct: real)` command per contracts/activator-rules.md Schema Extension section
- [ ] T005 [P] Create KQL ingestion mapping update in `src/kql/schema-extension/update-mapping.kql`: `.alter table balloon_telemetry ingestion json mapping "TelemetryMapping"` with all 15 fields including `battery_pct` at JSONPath `$.battery_pct` per quickstart.md Step 2b
- [ ] T006 [P] Add `battery_pct` field to Python Pydantic model in `src/simulator/models.py`: add `battery_pct: float | None = Field(default=None, ge=0.0, le=100.0, description="Onboard battery percentage (0-100). None if sensor not equipped.")` as field 15 to `TelemetryPayload` per data-model.md and research R6
- [ ] T007 [P] Add `battery_pct` validation test in `src/simulator/test_models.py`: test `battery_pct=None` is valid (backward compat), test `battery_pct=85.0` is valid, test `battery_pct=-1` and `battery_pct=101` raise ValidationError, test TelemetryPayload serialization includes `battery_pct` when set and null when None
- [ ] T008 [P] Add `battery_pct` to TypeScript Zod schema in `src/mcp-server/src/types.ts`: add `battery_pct: z.number().min(0).max(100).optional()` to the telemetry schema per data-model.md cross-layer alignment
- [ ] T009 Run KQL schema extension against Eventhouse: execute `add-battery-pct.kql` then `update-mapping.kql` in the Fabric portal KQL queryset against the `skynav-eventhouse` database. Verify with `balloon_telemetry | getschema` that `battery_pct` column (type `real`) exists. Verify existing rows show `null` for `battery_pct` with `balloon_telemetry | take 5 | project balloon_id, timestamp, battery_pct`
- [ ] T010 Update IoT simulator battery generation in `src/simulator/balloon.py`: when generating `TelemetryPayload`, set `battery_pct` to a value starting at 100.0 and decreasing by 0.1–0.3 per tick (simulating battery drain), clamped to 0.0 minimum. Use `None` for ~10% of balloons to simulate unequipped sensors for backward compatibility testing

**Checkpoint**: Schema extension complete — 15-field telemetry records with `battery_pct` are ingested and queryable.

---

## Phase 3: User Story 1 — Activator Infrastructure Provisioning (Priority: P1)

**Goal**: Provision foundational Activator/Reflex infrastructure in the Fabric "skynav" workspace: data source connection, Teams webhook, Power BI streaming dataset, and SkyNav Agent webhook. All 5 rules depend on this infrastructure.

**Independent Test**: Data source connection streams live data from `balloon_telemetry`. Teams webhook responds to test POST. Power BI streaming dataset accepts test row. SkyNav Agent endpoint returns 200 on test ping. All connection strings sourced from `SKYNAV_*` env vars.

- [ ] T011 [US1] Provision Activator data source connection in Fabric portal: open the "skynav" workspace → create new Activator/Reflex item → configure data source to connect to the `balloon_telemetry` Eventhouse table via Eventstream. Set the object identifier to `balloon_id`. Verify the Activator sees live telemetry records flowing from the IoT simulator. Document the exact portal steps (navigation path, button clicks, field values) in `src/activator/README.md`
- [ ] T012 [P] [US1] Configure Microsoft Teams incoming webhook: in the Teams admin center or channel settings, create an incoming webhook connector on the SkyNav operations channel. Copy the webhook URL and set it as `SKYNAV_TEAMS_WEBHOOK_URL` in `.env`. Validate with a test POST using PowerShell: `Invoke-RestMethod -Uri $env:SKYNAV_TEAMS_WEBHOOK_URL -Method POST -ContentType "application/json" -Body '{"type":"message","attachments":[{"contentType":"application/vnd.microsoft.card.adaptive","content":{"type":"AdaptiveCard","version":"1.5","body":[{"type":"TextBlock","text":"SkyNav webhook test"}]}}]}'`
- [ ] T013 [P] [US1] Create Power BI streaming dataset in Power BI service: navigate to workspace "skynav" → New → Streaming dataset → API type. Name: `SkyNav Low Propane Alerts`. Define 12 columns per quickstart.md Step 4 (balloon_id Text, timestamp DateTime, propane_level_pct Number, latitude Number, longitude Number, nearest_site_1_name Text, nearest_site_1_distance_km Number, nearest_site_2_name Text, nearest_site_2_distance_km Number, nearest_site_3_name Text, nearest_site_3_distance_km Number, enrichment_status Text). Enable Historic data analysis. Copy the push URL and set as `SKYNAV_POWERBI_STREAMING_URL` in `.env`. Validate with a test row POST
- [ ] T014 [P] [US1] Register SkyNav Agent webhook endpoint: verify the MCP server endpoint at `SKYNAV_AGENT_WEBHOOK_URL` is reachable. If not yet deployed, document the expected endpoint path (e.g., `/api/alerts`). Test with: `Invoke-RestMethod -Uri $env:SKYNAV_AGENT_WEBHOOK_URL -Method POST -ContentType "application/json" -Headers @{Authorization="Bearer $env:SKYNAV_AGENT_WEBHOOK_TOKEN"} -Body '{"alert_type":"test","alert_id":"test-001"}'` — expect 200 or 202 response. Set `SKYNAV_AGENT_WEBHOOK_URL` and `SKYNAV_AGENT_WEBHOOK_TOKEN` in `.env`
- [ ] T015 [US1] Verify all infrastructure health: confirm in Fabric portal that the Activator item shows a healthy data source connection with live data. Confirm Teams webhook, Power BI push URL, and Agent webhook all respond to test payloads. Document the verification results in `src/activator/README.md` under an "Infrastructure Status" section

**Checkpoint**: All 4 infrastructure components provisioned and verified — rules can now be created.

---

## Phase 4: User Story 2 — Rapid Descent Critical Alert Rule (Priority: P1) 🎯 MVP

**Goal**: Create the "Rapid Descent" Activator rule monitoring vertical speed < -3 m/s sustained for 15s. Delivers critical-priority Teams Adaptive Card enriched with IQ balloon details.

**Independent Test**: Simulate telemetry with altitude decreasing at >3 m/s for 15+ seconds. Verify critical-priority Teams Adaptive Card arrives within 30 seconds with balloon_id, descent rate, altitude, GPS, and IQ-enriched balloon model/registration.

- [ ] T016 [P] [US2] Create KQL condition file `src/activator/rules/rapid-descent.kql` with the rapid descent detection query per contracts/activator-rules.md Rule 4: compute vertical speed from consecutive `altitude_m` readings using `prev()`, filter for `vertical_speed_ms < -3.0` sustained across records within a 15-second trailing window, require `record_count >= 2` and time span `>= 10s`. Include suppression join against `flight_alerts` table
- [ ] T017 [P] [US2] Create KQL enrichment query `src/kql/enrichment/enrich-balloon.kql` per contracts/activator-rules.md Rule 4 IQ Enrichment: `left outer join` with `iq_balloons` on `balloon_id` to resolve `registration`, `envelope_type`, `envelope_volume_m3`, `max_payload_kg`, `max_passengers`. Set `enrichment_status = iff(isempty(registration), "unavailable", "enriched")`
- [ ] T018 [P] [US2] Create Adaptive Card template `src/activator/templates/rapid-descent-card.json` per contracts/adaptive-cards.md Template 2: critical-priority card with `attention` style, descent details FactSet (vertical speed, altitude, sustained duration), balloon position FactSet, IQ-enriched balloon details (registration, envelope type, volume, payload), "View in Dashboard" action. Use Adaptive Card schema v1.5
- [ ] T019 [P] [US2] Create rule definition JSON `src/activator/rules/rapid-descent.json` capturing the rule configuration: rule_id `rule-rapid-descent`, severity `critical`, condition_type `sustained`, sustained_duration_s `15`, iq_entity `Balloon`, action_destination `teams_adaptive_card`, suppression_window_min `10`, enabled `true`, with references to the KQL condition file and Adaptive Card template
- [ ] T020 [US2] Provision "Rapid Descent Critical" rule in Fabric Activator portal: open the Activator item → New Rule → set source to `balloon_telemetry`, object to `balloon_id`. Configure condition using the KQL expression from `rapid-descent.kql` (sustained vertical speed < -3 m/s for 15s). Set cooldown to 10 minutes. Configure action as Teams incoming webhook using `SKYNAV_TEAMS_WEBHOOK_URL` with the `rapid-descent-card.json` template. Activate the rule. Document portal steps in `src/activator/README.md`
- [ ] T021 [US2] Create rapid descent test scenario in `src/simulator/scenarios.py`: add a `rapid_descent_scenario` function that generates telemetry for one balloon with altitude decreasing at 4 m/s for 20 seconds (4 consecutive records at 5s intervals, each dropping 20m). The scenario should start at cruising altitude (800m) and descend rapidly. GPS coordinates in Loire Valley. Run the scenario and verify the Rapid Descent rule fires and a Teams notification is received

**Checkpoint**: Rapid Descent rule operational — critical alerts delivered via Teams.

---

## Phase 5: User Story 3 — Strong Wind Alert Rule (Priority: P1)

**Goal**: Create the "Strong Wind" Activator rule monitoring `wind_speed_kmh > 25` sustained for 30s. Delivers Teams notification enriched with IQ pilot name and certification.

**Independent Test**: Simulate telemetry with wind_speed_kmh > 25 for 30+ seconds. Verify Teams notification arrives with pilot name, certification level, wind speed, direction, and balloon position.

- [ ] T022 [P] [US3] Create KQL condition file `src/activator/rules/strong-wind.kql` per contracts/activator-rules.md Rule 1: query `balloon_telemetry` in trailing 30s window, summarize min/max/avg wind by balloon_id, filter for `min_wind > 25` and `record_count >= 3` and time span `>= 20s`. Include latest position, heading, wind direction, and pilot_name. Include suppression join against `flight_alerts` table
- [ ] T023 [P] [US3] Create KQL enrichment query `src/kql/enrichment/enrich-pilot.kql` per contracts/activator-rules.md Rule 1 IQ Enrichment: `left outer join` with `iq_pilot_balloon_certification` on `balloon_id`, then `left outer join` with `iq_pilots` on `pilot_id` to resolve `pilot_name_iq`, `certification_level`, `contact_phone`, `contact_email`. Set `enrichment_status` flag
- [ ] T024 [P] [US3] Create Adaptive Card template `src/activator/templates/strong-wind-card.json` per contracts/adaptive-cards.md Template 1: warning-style card with pilot information FactSet (name, certification, contact), wind conditions FactSet (speed, direction, sustained duration, min/max in window), balloon position FactSet, "View in Dashboard" action. Use Adaptive Card schema v1.5
- [ ] T025 [P] [US3] Create rule definition JSON `src/activator/rules/strong-wind.json` capturing: rule_id `rule-strong-wind`, severity `warning`, condition_type `sustained`, sustained_duration_s `30`, iq_entity `Pilot`, action_destination `teams_adaptive_card`, suppression_window_min `10`, enabled `true`
- [ ] T026 [US3] Provision "Strong Wind Alert" rule in Fabric Activator portal: open Activator → New Rule → source `balloon_telemetry`, object `balloon_id`. Configure condition from `strong-wind.kql` (wind > 25 km/h sustained 30s). Set cooldown 10 min. Action: Teams webhook with `strong-wind-card.json` template. Activate. Document portal steps
- [ ] T027 [US3] Create strong wind test scenario in `src/simulator/scenarios.py`: add a `strong_wind_scenario` function generating telemetry with `wind_speed_kmh` between 26–31 for 35 seconds (7 records at 5s intervals). Also generate a sub-threshold scenario at 24 km/h to verify no false positive. Run and verify the Strong Wind rule fires only for the above-threshold scenario

**Checkpoint**: Strong Wind rule operational — pilot-enriched alerts delivered via Teams.

---

## Phase 6: User Story 4 — Restricted Zone Approach Warning Rule (Priority: P2)

**Goal**: Create the "Restricted Zone Approach" Activator rule monitoring geo-distance < 2 km from active restricted zones. Delivers webhook POST to SkyNav Agent enriched with IQ zone details.

**Independent Test**: Simulate telemetry with GPS within 2 km of a known restricted zone. Verify webhook POST to SkyNav Agent contains zone_id, distance, zone type, ceiling, authority, and balloon position.

- [ ] T028 [P] [US4] Create KQL condition file `src/activator/rules/restricted-zone.kql` per contracts/activator-rules.md Rule 3: cross-join `balloon_telemetry` (latest per balloon) with `iq_restricted_zones` (filtered for `is_active == true` and within active time period), compute `geo_distance_2points()` between balloon position and zone centroid, filter for `distance_m < 2000`. Include suppression join
- [ ] T029 [P] [US4] Create KQL enrichment query `src/kql/enrichment/enrich-zones.kql` per contracts/activator-rules.md Rule 3: the restricted zone query already joins with `iq_restricted_zones` inline, resolving `zone_id`, `zone_name`, `zone_type`, `altitude_floor_m`, `altitude_ceiling_m`, `controlling_authority`, `active_start`, `active_end`, `boundary_geojson`. Set `enrichment_status` flag
- [ ] T030 [P] [US4] Create rule definition JSON `src/activator/rules/restricted-zone.json` capturing: rule_id `rule-restricted-zone`, severity `warning`, condition_type `proximity`, sustained_duration_s `null`, iq_entity `RestrictedZone`, action_destination `webhook`, suppression_window_min `10`, enabled `true`. Include webhook payload schema reference per contracts/activator-webhook.contract.md
- [ ] T031 [US4] Provision "Restricted Zone Approach" rule in Fabric Activator portal: open Activator → New Rule → source `balloon_telemetry`, object `balloon_id`. Configure condition from `restricted-zone.kql` (geo-distance < 2 km from active zone). Set cooldown 10 min. Action: Custom endpoint (webhook POST) to `SKYNAV_AGENT_WEBHOOK_URL` with Bearer token from `SKYNAV_AGENT_WEBHOOK_TOKEN`. Payload per contracts/activator-webhook.contract.md. Activate. Document portal steps
- [ ] T032 [US4] Create restricted zone test scenario in `src/simulator/scenarios.py`: add a `restricted_zone_scenario` function generating telemetry with GPS coordinates within 1.5 km of the Tours Airport CTR zone (centroid ~47.44°N, 0.73°E). Also generate a far-away scenario (>3 km) to verify no false positive. Run and verify the webhook POST is sent only for the proximity scenario

**Checkpoint**: Restricted Zone rule operational — automated reroute alerts delivered via webhook.

---

## Phase 7: User Story 5 — Low Propane Warning Rule (Priority: P2)

**Goal**: Create the "Low Propane" Activator rule monitoring `propane_level_pct < 20`. Delivers Power BI alert enriched with IQ nearby landing sites.

**Independent Test**: Simulate telemetry with propane_level_pct at 18%. Verify Power BI streaming dataset receives a row with propane percentage, balloon_id, and nearest 3 landing sites with coordinates/distances.

- [ ] T033 [P] [US5] Create KQL condition file `src/activator/rules/low-propane.kql` per contracts/activator-rules.md Rule 2: query `balloon_telemetry` in trailing 1m window, filter for `propane_level_pct < 20`, take latest record per balloon via `arg_max(timestamp, *)`. Include suppression join
- [ ] T034 [P] [US5] Create KQL enrichment query `src/kql/enrichment/enrich-sites.kql` per contracts/activator-rules.md Rule 2 IQ Enrichment: cross-join trigger with `iq_sites` (filtered for `site_type in ("landing", "both")`), compute `geo_distance_2points()` for each site, rank by distance, take top 3 nearest sites per balloon. Set `enrichment_status` flag
- [ ] T035 [P] [US5] Create rule definition JSON `src/activator/rules/low-propane.json` capturing: rule_id `rule-low-propane`, severity `warning`, condition_type `threshold`, sustained_duration_s `null`, iq_entity `Site`, action_destination `powerbi_streaming`, suppression_window_min `10`, enabled `true`. Include Power BI push payload schema per contracts/alert-payloads.md flattened format
- [ ] T036 [US5] Provision "Low Propane Warning" rule in Fabric Activator portal: open Activator → New Rule → source `balloon_telemetry`, object `balloon_id`. Configure condition from `low-propane.kql` (propane < 20%). Set cooldown 10 min. Action: Power BI streaming dataset push to `SKYNAV_POWERBI_STREAMING_URL` with flattened schema (12 columns). Activate. Document portal steps
- [ ] T037 [US5] Create low propane test scenario in `src/simulator/scenarios.py`: add a `low_propane_scenario` function generating telemetry with `propane_level_pct` at 18% for one balloon (1 record triggers instant rule). Also generate an above-threshold scenario (21%) to verify no false positive. Run and verify Power BI dataset receives the alert row

**Checkpoint**: Low Propane rule operational — fuel alerts delivered to Power BI with nearest landing sites.

---

## Phase 8: User Story 6 — Low Battery Maintenance Notification Rule (Priority: P3)

**Goal**: Create the "Low Battery" Activator rule monitoring `battery_pct < 15`. Delivers maintenance notification enriched with IQ flight context. Gracefully skips records missing `battery_pct`. Depends on Phase 2 schema extension.

**Independent Test**: Simulate telemetry with battery_pct at 12%. Verify maintenance notification arrives with battery percentage, balloon_id, and IQ-enriched flight hours. Also verify records with `battery_pct = null` do NOT trigger the rule.

- [ ] T038 [P] [US6] Create KQL condition file `src/activator/rules/low-battery.kql` per contracts/activator-rules.md Rule 5: query `balloon_telemetry` in trailing 1m window, filter for `isnotnull(battery_pct)` AND `battery_pct < 15` (FR-031 backward compat), take latest record per balloon. Include suppression join
- [ ] T039 [P] [US6] Create KQL enrichment query `src/kql/enrichment/enrich-flight.kql` per contracts/activator-rules.md Rule 5 IQ Enrichment: `left outer join` with `iq_flights` (filtered for `status == "active"`) on `balloon_id` to resolve `flight_id`, `departure_time`, `flight_hours`. Generate `maintenance_ticket_ref` as `strcat("MT-", balloon_id, "-", format_datetime(now(), "yyyyMMdd"))`. Set `enrichment_status` flag
- [ ] T040 [P] [US6] Create Adaptive Card template `src/activator/templates/low-battery-card.json` per contracts/adaptive-cards.md: info-style card with default styling, battery details FactSet (battery_pct, balloon_id, flight_hours), maintenance info (ticket ref, recommended action), "View in Dashboard" action. Use Adaptive Card schema v1.5
- [ ] T041 [P] [US6] Create rule definition JSON `src/activator/rules/low-battery.json` capturing: rule_id `rule-low-battery`, severity `info`, condition_type `threshold`, sustained_duration_s `null`, iq_entity `Flight`, action_destination `email_and_teams`, suppression_window_min `10`, enabled `true`
- [ ] T042 [US6] Provision "Low Battery Maintenance" rule in Fabric Activator portal: open Activator → New Rule → source `balloon_telemetry`, object `balloon_id`. Configure condition from `low-battery.kql` (battery_pct < 15 AND NOT NULL). Set cooldown 10 min. Action: Email to `SKYNAV_MAINTENANCE_EMAIL` AND Teams webhook with `low-battery-card.json` template. Activate. Document portal steps
- [ ] T043 [US6] Create low battery test scenario in `src/simulator/scenarios.py`: add a `low_battery_scenario` function generating telemetry with `battery_pct=12` for one balloon (triggers rule) and `battery_pct=None` for another balloon (must NOT trigger — backward compat). Also generate above-threshold `battery_pct=16` to verify no false positive. Run and verify notification for the low-battery balloon only

**Checkpoint**: Low Battery rule operational — maintenance notifications delivered with flight context.

---

## Phase 9: User Story 7 — IQ Ontology Enrichment for All Rules (Priority: P2)

**Goal**: Verify all 5 rules enrich their alert payloads via IQ ontology. Verify graceful degradation when IQ is unavailable — alerts still fire with raw telemetry and `enrichment_status: "unavailable"`.

**Independent Test**: Trigger each rule individually and verify enrichment data is present. Then simulate IQ unavailability and verify all rules still fire with raw data and a missing-enrichment flag.

- [ ] T044 [US7] Populate IQ ontology seed data: ensure the following IQ entity tables contain test records in the Fabric workspace — `iq_balloons` (at least B-001, B-002, B-003 with registration, envelope_type, volume, payload), `iq_pilots` (at least 3 pilots with name, license, contact), `iq_pilot_balloon_certification` (junction linking pilots to balloons with certification level), `iq_sites` (Amboise, Chenonceau, Chaumont-sur-Loire with GPS, elevation, facilities, site_type), `iq_restricted_zones` (Tours Airport CTR with centroid, boundary GeoJSON, altitude limits, active period, controlling authority), `iq_flights` (at least 1 active flight per balloon with flight_hours). Document the seed data in `src/activator/README.md`
- [ ] T045 [US7] Validate enrichment for each rule: trigger each of the 5 rules independently (using scenarios from US2–US6) and verify the notification payload contains the correct IQ-enriched fields: Strong Wind → pilot_name_iq, certification_level; Rapid Descent → registration, envelope_type; Restricted Zone → zone_name, controlling_authority; Low Propane → nearest 3 sites with distances; Low Battery → flight_hours, maintenance_ticket_ref. Capture sample payloads as evidence
- [ ] T046 [US7] Validate graceful degradation: temporarily rename or drop an IQ ontology table (e.g., `iq_balloons`), trigger the Rapid Descent rule, and verify the alert still fires with `enrichment_status: "unavailable"` and null enrichment fields. Restore the table afterward. Repeat for at least one other rule to confirm the `left outer join` pattern works across all rules

**Checkpoint**: IQ enrichment verified across all rules, including degradation mode.

---

## Phase 10: User Story 8 — End-to-End Rule Validation with Simulated Telemetry (Priority: P2)

**Goal**: Validate all 5 rules end-to-end using IoT simulator test scenarios. Each scenario triggers exactly the expected rule, enrichment is present, and notifications arrive at the correct destination.

**Independent Test**: Run 5 scenarios (one per rule). Verify each triggers exactly the expected rule. Run a compound scenario (rapid descent + high wind) and verify both rules fire independently.

- [ ] T047 [US8] Run end-to-end strong wind validation: execute the strong wind scenario from `src/simulator/scenarios.py`. Verify: (1) Strong Wind rule fires, (2) Teams Adaptive Card received with pilot name, wind speed, position, (3) no other rules fire, (4) sub-threshold scenario does NOT trigger. Record results
- [ ] T048 [P] [US8] Run end-to-end low propane validation: execute the low propane scenario. Verify: (1) Low Propane rule fires, (2) Power BI streaming dataset receives row with propane_pct and nearest sites, (3) no other rules fire, (4) above-threshold scenario does NOT trigger
- [ ] T049 [P] [US8] Run end-to-end restricted zone validation: execute the restricted zone scenario. Verify: (1) Restricted Zone rule fires, (2) webhook POST received at SkyNav Agent endpoint with zone details, (3) no other rules fire, (4) far-away scenario does NOT trigger
- [ ] T050 [P] [US8] Run end-to-end rapid descent validation: execute the rapid descent scenario. Verify: (1) Rapid Descent rule fires, (2) critical Teams Adaptive Card received with descent rate, balloon details, (3) no other rules fire, (4) slow-descent scenario (2.5 m/s) does NOT trigger
- [ ] T051 [P] [US8] Run end-to-end low battery validation: execute the low battery scenario. Verify: (1) Low Battery rule fires for battery_pct=12, (2) maintenance notification received with flight hours, (3) no alert for battery_pct=None records, (4) no alert for battery_pct=16
- [ ] T052 [US8] Run compound scenario validation: create and execute a compound scenario in `src/simulator/scenarios.py` where one balloon has both `wind_speed_kmh=28` (sustained 35s) AND `altitude_m` descending at 4 m/s (sustained 20s). Verify BOTH the Strong Wind AND Rapid Descent rules fire independently, each delivering its own notification. Verify no interference between the alerts
- [ ] T053 [US8] Validate suppression behavior: trigger the Strong Wind rule, wait less than 10 minutes, and re-trigger with the same balloon. Verify no duplicate alert is sent. Wait 10+ minutes and re-trigger — verify the alert fires again. Test with at least one more rule type
- [ ] T054 [US8] Verify version control alignment: for each of the 5 rules, compare the KQL condition in the `.kql` file committed to the repository against the condition deployed in the Activator rule (visible in Fabric portal). Document that all 5 match (SC-011)

**Checkpoint**: All 5 rules validated end-to-end — pipeline from telemetry ingestion to notification delivery confirmed operational.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: Final documentation, environment cleanup, and production readiness.

- [ ] T055 Update `src/activator/README.md` with complete deployment guide: consolidate all portal provisioning steps from US1–US6 into a single operational runbook. Include: prerequisites checklist, infrastructure provisioning (4 steps), rule creation (5 rules with settings tables), schema extension steps, IQ seed data, environment variable reference, troubleshooting (webhook rotation, IQ unavailability, suppression tuning). Target: an operator can provision everything within 60 minutes (SC-012)
- [ ] T056 [P] Create `src/activator/rules/README.md` documenting the 5 rule files: for each `.kql` + `.json` pair, list the rule name, severity, threshold, sustained duration, IQ entity, action destination, and the FR/SC requirements it satisfies per contracts/activator-rules.md traceability table
- [ ] T057 [P] Verify no hardcoded secrets (SC-013): grep the entire `src/activator/` and `src/kql/` directories for any hardcoded URLs, tokens, passwords, or connection strings. All values must reference `SKYNAV_*` environment variables. Fix any violations found
- [ ] T058 [P] Update `specs/003-activator-rules/checklists/requirements.md`: mark all functional requirements (FR-001 through FR-031) as implemented with a reference to the task that addresses each requirement

---

## Dependencies

```
Phase 1 (Setup)
  └─► Phase 2 (Schema Extension)
       └─► Phase 3 (US1: Infrastructure)
            ├─► Phase 4 (US2: Rapid Descent) ─────────────┐
            ├─► Phase 5 (US3: Strong Wind) ───────────────┤
            ├─► Phase 6 (US4: Restricted Zone) ───────────┤
            ├─► Phase 7 (US5: Low Propane) ───────────────┤
            └─► Phase 8 (US6: Low Battery) [needs Phase 2]┤
                                                          ▼
                                              Phase 9 (US7: IQ Enrichment) [needs all rules]
                                                          │
                                                          ▼
                                              Phase 10 (US8: E2E Validation) [needs all rules + IQ]
                                                          │
                                                          ▼
                                              Phase 11 (Polish)
```

### Parallel Execution Opportunities

**After Phase 3 (Infrastructure) completes**, Phases 4–8 can run in parallel:
- **Worker A**: Phase 4 (Rapid Descent) → Phase 5 (Strong Wind)
- **Worker B**: Phase 6 (Restricted Zone) → Phase 7 (Low Propane)
- **Worker C**: Phase 8 (Low Battery)

Within each phase, tasks marked `[P]` can run in parallel (KQL file + enrichment query + template + JSON definition are independent files).

Phase 9 (IQ Enrichment validation) requires all 5 rules to be deployed.
Phase 10 (E2E Validation) requires Phase 9 + all scenarios created.

---

## Implementation Strategy

1. **MVP**: Phase 1 + Phase 2 + Phase 3 (Infrastructure) + Phase 4 (Rapid Descent — life-safety critical)
2. **P1 Complete**: Add Phase 5 (Strong Wind)
3. **P2 Rules**: Phases 6–8 in parallel (Restricted Zone, Low Propane, Low Battery)
4. **Enrichment & Validation**: Phase 9 + Phase 10 (require all rules)
5. **Ship**: Phase 11 (Polish)

---

## Summary

| Metric | Value |
|--------|-------|
| **Total Tasks** | 58 (T001–T058) |
| **Phase 1 — Setup** | 3 tasks |
| **Phase 2 — Foundational** | 7 tasks |
| **Phase 3 — US1: Infrastructure** | 5 tasks |
| **Phase 4 — US2: Rapid Descent** | 6 tasks |
| **Phase 5 — US3: Strong Wind** | 6 tasks |
| **Phase 6 — US4: Restricted Zone** | 5 tasks |
| **Phase 7 — US5: Low Propane** | 5 tasks |
| **Phase 8 — US6: Low Battery** | 6 tasks |
| **Phase 9 — US7: IQ Enrichment** | 3 tasks |
| **Phase 10 — US8: E2E Validation** | 8 tasks |
| **Phase 11 — Polish** | 4 tasks |
| **Parallelizable tasks** | 34 (marked [P]) |
| **Infrastructure provisioning tasks** | 9 (portal/API steps) |
| **KQL condition files** | 5 |
| **KQL enrichment queries** | 5 |
| **Adaptive Card templates** | 3 (strong-wind, rapid-descent, low-battery) |
| **Rule JSON definitions** | 5 |
| **Simulator scenarios** | 6 (5 individual + 1 compound) |
| **MVP scope** | Phases 1–4 (US1 Infrastructure + US2 Rapid Descent) |
