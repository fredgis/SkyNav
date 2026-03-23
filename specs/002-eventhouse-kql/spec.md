# Feature Specification: Real-Time Intelligence Data Pipeline

**Feature Branch**: `002-eventhouse-kql`  
**Created**: 2026-03-16  
**Status**: Draft  
**Input**: User description: "Full Real-Time Intelligence data pipeline for SkyNav — infrastructure provisioning (Azure Event Hub, Fabric Eventhouse, Eventstream) plus KQL data platform (3 tables, ingestion mappings, update policies, query library)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Azure Event Hub Provisioning (Priority: P1)

A platform engineer provisions the Azure Event Hub infrastructure required for the SkyNav telemetry pipeline. They register the Microsoft.EventHub provider on the Azure subscription, create an Event Hub namespace "skynav-eventhub-ns" (Standard SKU) in the SKYNAV resource group (francecentral), and create the "balloon-telemetry" Event Hub with 4 partitions and 24-hour message retention. They then create two shared access policies: a "simulator-send" policy with Send permission (used by the Python IoT simulator) and a "fabric-listen" policy with Listen permission (used by Fabric Eventstream). All provisioning is done via Azure CLI commands and is fully automatable.

**Why this priority**: The Event Hub is the entry point for all telemetry data. Without it, the IoT simulator has nowhere to send data and nothing downstream can function. This is the first infrastructure dependency.

**Independent Test**: Run the provisioning commands against the Azure subscription. Verify the namespace, Event Hub, and access policies exist via `az eventhubs` commands. Retrieve both connection strings and confirm they're valid by connecting a test consumer/producer.

**Acceptance Scenarios**:

1. **Given** the Azure subscription ME-MngEnvMCAP294737-frgisber-1, **When** the Microsoft.EventHub provider registration is requested, **Then** the provider is registered or already in "Registered" state.
2. **Given** the SKYNAV resource group in francecentral, **When** the Event Hub namespace "skynav-eventhub-ns" is created with Standard SKU, **Then** it provisions successfully and is accessible.
3. **Given** the namespace exists, **When** the "balloon-telemetry" Event Hub is created with 4 partitions and 24-hour retention, **Then** the Event Hub is operational and accepts messages.
4. **Given** the Event Hub exists, **When** shared access policies "simulator-send" (Send) and "fabric-listen" (Listen) are created, **Then** connection strings can be retrieved for each policy with the correct permission scope.
5. **Given** the "simulator-send" connection string is set as `SKYNAV_EVENTHUB_CONNECTION_STRING`, **When** the IoT simulator starts, **Then** it successfully sends telemetry to the Event Hub.

---

### User Story 2 — Fabric Eventhouse and KQL Database Setup (Priority: P1)

A platform engineer creates a Fabric Eventhouse named "skynav-eventhouse" in the "skynav" Fabric workspace and creates the KQL database "skynav-db" within it. They then create three KQL tables — `balloon_telemetry`, `weather_observations`, and `flight_alerts` — with schemas aligned to the upstream data contracts. A JSON ingestion mapping "TelemetryMapping" is created on `balloon_telemetry` to parse the IoT simulator's TelemetryPayload JSON.

**Why this priority**: The Eventhouse and KQL tables are the storage and query destination for all telemetry. Without them, ingested data has nowhere to land. This is co-priority with Event Hub provisioning because both are needed for the end-to-end pipeline.

**Independent Test**: After creation, connect to the Eventhouse via KQL and run `.show tables` to verify all 3 tables exist with correct schemas. Run `.show table balloon_telemetry ingestion json mapping` to verify TelemetryMapping is present and maps all 14 fields.

**Acceptance Scenarios**:

1. **Given** the "skynav" Fabric workspace exists, **When** an Eventhouse named "skynav-eventhouse" is created, **Then** it is accessible and shows in the workspace.
2. **Given** the Eventhouse exists, **When** the KQL database "skynav-db" is created, **Then** it accepts KQL management commands.
3. **Given** the KQL database exists, **When** the `balloon_telemetry` table is created, **Then** it has 14 columns matching the TelemetryPayload contract: balloon_id (string), timestamp (datetime), latitude (real), longitude (real), altitude_m (real), heading_deg (real), speed_kmh (real), wind_speed_kmh (real), wind_direction_deg (real), temperature_c (real), propane_level_pct (real), passenger_count (int), flight_phase (string), pilot_name (string).
4. **Given** the KQL database exists, **When** the `weather_observations` and `flight_alerts` tables are created, **Then** they have appropriate schemas for external weather data and generated alerts respectively.
5. **Given** the `balloon_telemetry` table exists, **When** the "TelemetryMapping" JSON ingestion mapping is created, **Then** it maps all 14 JSON fields from the IoT simulator payload to the corresponding table columns.

---

### User Story 3 — Eventstream Pipeline Configuration (Priority: P1)

A platform engineer configures a Fabric Eventstream to route data from the Azure Event Hub "balloon-telemetry" to the Eventhouse `balloon_telemetry` table using the "fabric-listen" access policy. The Eventstream applies the "TelemetryMapping" JSON mapping during ingestion. Once active, telemetry flows end-to-end from the IoT simulator through Event Hub into the Eventhouse in near real-time.

**Why this priority**: The Eventstream is the bridge between Azure Event Hub and Fabric Eventhouse. Without it, the two systems are disconnected and no data flows. This completes the end-to-end pipeline.

**Independent Test**: Start the IoT simulator, wait 60 seconds, then query `balloon_telemetry | count` in the Eventhouse. Verify the count is growing. Query a sample record and verify all 14 fields are correctly populated.

**Acceptance Scenarios**:

1. **Given** the Event Hub and Eventhouse are provisioned, **When** a Fabric Eventstream is configured with the "fabric-listen" connection string as source and `balloon_telemetry` as destination, **Then** the Eventstream is in "Running" state.
2. **Given** the Eventstream is active and the IoT simulator is running, **When** telemetry is emitted, **Then** records appear in the `balloon_telemetry` table within 30 seconds.
3. **Given** a telemetry record arrives via Eventstream, **When** it is queried in the Eventhouse, **Then** all 14 fields are correctly populated with no data loss, truncation, or type coercion errors.
4. **Given** the IoT simulator partitions messages by balloon_id, **When** records arrive via Eventstream, **Then** records for the same balloon are ingested in chronological order.

---

### User Story 4 — Fleet Position Tracking Query (Priority: P1)

A fleet operations manager queries the Eventhouse to see the most recent known position and status of every balloon in the fleet. The query returns one row per active balloon showing its latest GPS coordinates, altitude, flight phase, speed, and pilot name — enabling a real-time operational picture.

**Why this priority**: Fleet position awareness is the primary use case for the dashboard and AI agent. Operators need to know where every balloon is right now, making this the most-queried pattern on the platform.

**Independent Test**: With at least 3 balloons actively transmitting telemetry, run the fleet position query. Verify it returns exactly one row per balloon with the most recent data, and that the timestamp of each row is within the last telemetry interval.

**Acceptance Scenarios**:

1. **Given** 3 balloons are actively transmitting telemetry, **When** the fleet position query is executed, **Then** it returns exactly 3 rows — one per balloon — each showing the balloon's most recent position.
2. **Given** a balloon has transmitted 100 telemetry records, **When** the fleet position query runs, **Then** only the latest record for that balloon is returned (not duplicates or historical data).
3. **Given** a balloon has landed and stopped transmitting, **When** the fleet position query runs, **Then** the balloon still appears with its last known position and flight_phase = "landed".

---

### User Story 5 — Time-Series Aggregations (Priority: P2)

A data analyst queries the Eventhouse to view aggregated telemetry trends over time. Using 5-minute time windows, they can see average altitude, average temperature, average speed, and min/max propane levels for each balloon — enabling trend analysis and operational reporting.

**Why this priority**: Aggregated trends are essential for understanding flight patterns, generating reports, and feeding the AI agent with summarized context. They build on the raw ingested data from P1 stories.

**Independent Test**: With at least 30 minutes of telemetry data in the Eventhouse, run the time-series aggregation query for a single balloon. Verify it returns one row per 5-minute window with correctly computed averages and min/max values.

**Acceptance Scenarios**:

1. **Given** 30 minutes of telemetry data for a balloon, **When** the 5-minute aggregation query runs, **Then** it returns 6 rows (one per 5-minute bin) with average altitude, average temperature, average speed, and min/max propane levels.
2. **Given** a time range is specified in the query, **When** executed, **Then** only bins within that time range are returned (no data leakage outside the window).
3. **Given** a balloon has no data in a particular 5-minute bin, **When** the aggregation runs, **Then** that bin is omitted from the results (no null-filled phantom rows).

---

### User Story 6 — Anomaly Detection on Altitude and Temperature (Priority: P2)

A safety analyst runs anomaly detection queries against the Eventhouse to identify balloons exhibiting unusual altitude or temperature patterns. The system uses time-series decomposition (`series_decompose_anomalies`) to flag data points that deviate significantly from expected behavior — such as sudden altitude drops, unexpected altitude spikes, or abnormal temperature readings.

**Why this priority**: Anomaly detection enables proactive safety monitoring. Identifying unusual flight patterns before they become incidents is a high-value capability that differentiates the platform. It depends on having sufficient ingested data (P1).

**Independent Test**: Ingest telemetry that includes both normal flight data and at least one balloon with an anomalous event (e.g., emergency scenario with rapid altitude drop). Run the anomaly detection query and verify it flags the anomalous balloon while not flagging normal flights.

**Acceptance Scenarios**:

1. **Given** telemetry data spanning at least 30 minutes for a balloon, **When** the altitude anomaly detection query runs, **Then** it returns a time-series with anomaly scores and flags for each data point.
2. **Given** a balloon experiences a sudden altitude drop (e.g., emergency scenario), **When** anomaly detection is applied to its altitude series, **Then** the drop period is flagged as anomalous (positive anomaly flag).
3. **Given** a balloon flying under normal conditions, **When** anomaly detection runs on its temperature series, **Then** no data points are flagged as anomalous (all anomaly flags are zero).
4. **Given** anomaly detection results, **When** reviewing the output, **Then** each flagged point includes the original value, the expected baseline, and the anomaly score for interpretation.

---

### User Story 7 — Automated Alert Generation via KQL Update Policies (Priority: P2)

A fleet safety officer relies on automated alert generation to identify balloons with metrics outside safe operating ranges. KQL update policies on the `balloon_telemetry` table automatically evaluate incoming telemetry and write structured alert records to the `flight_alerts` table when conditions such as altitude exceeding safe ceiling, temperature outside normal range, propane critically low, or wind speed exceeding operational limits are detected — without requiring manual query execution.

**Why this priority**: Automated alert generation is critical for safety monitoring and feeds the dashboard's alert panel and the AI agent's proactive recommendations. Using KQL update policies ensures alerts are generated in near real-time as data arrives, with no external scheduler.

**Independent Test**: Ingest telemetry where one balloon has propane below 15% and another has altitude above the safe ceiling. Within 60 seconds, query `flight_alerts` and verify it contains alert records for both conditions with correct severity and alert type.

**Acceptance Scenarios**:

1. **Given** a balloon's propane_level_pct drops below 15%, **When** the telemetry is ingested, **Then** a "low_propane" alert record is automatically written to `flight_alerts` with severity "warning" or higher.
2. **Given** a balloon's altitude exceeds 1500m, **When** the telemetry is ingested, **Then** a "high_altitude" alert is automatically generated with severity "warning".
3. **Given** wind_speed_kmh exceeds 30 km/h for a balloon, **When** the telemetry is ingested, **Then** a "high_wind" alert is automatically generated.
4. **Given** a balloon is operating within all safe ranges, **When** its telemetry is ingested, **Then** no alert records are generated for that balloon.
5. **Given** an alert condition persists across multiple telemetry cycles, **When** telemetry continues arriving, **Then** the update policy does not generate duplicate alerts for the same ongoing condition within a 10-minute suppression window.

---

### User Story 8 — Weather Observation Correlation (Priority: P3)

A data analyst queries the Eventhouse to correlate balloon telemetry with weather observations. By joining balloon data with weather records on time windows and geographic proximity, they can analyze how weather conditions affect flight behavior — such as how ambient wind patterns correlate with balloon drift, or how regional temperature trends compare to onboard readings.

**Why this priority**: Weather correlation enriches the analytical capabilities of the platform and feeds the AI agent's contextual awareness. It is a secondary analytical feature that depends on both telemetry ingestion (P1) and the weather data pipeline.

**Independent Test**: With both `balloon_telemetry` and `weather_observations` populated for overlapping time periods and locations, run the correlation query. Verify it returns joined records matching on 10-minute time windows and geographic proximity.

**Acceptance Scenarios**:

1. **Given** `balloon_telemetry` and `weather_observations` contain data for the same time period and region, **When** the correlation query runs, **Then** it returns joined records matching on 10-minute time bins and location proximity.
2. **Given** a balloon is in a location with no nearby weather observation, **When** the correlation query runs, **Then** that balloon's record is not dropped — it appears with null weather fields or is clearly indicated as unmatched.
3. **Given** multiple weather observations within the proximity threshold, **When** correlating, **Then** the closest observation (by distance) is selected.

---

### Edge Cases

- What happens when the Azure Event Hub namespace provisioning fails due to naming conflict? The operator should receive a clear error and guidance to choose a different name or check for existing resources.
- What happens when the Microsoft.EventHub provider is not registered? Provisioning commands should detect this and register it first, or fail with a clear message.
- What happens when the Eventstream pipeline loses connectivity to Event Hubs? Data should be buffered and ingested once connectivity resumes — no silent data loss.
- What happens when malformed JSON arrives in Event Hubs (e.g., missing fields)? The Eventhouse should route malformed records to a dead-letter area or skip them without blocking valid ingestion.
- What happens when a balloon_id appears in telemetry but has never been seen before? The record should be ingested normally — the schema does not require pre-registration of balloon identities.
- What happens when the Eventhouse receives a burst of telemetry (many balloons simultaneously)? Ingestion should handle bursts without dropping records or significantly increasing latency.
- What happens when anomaly detection runs on a balloon with very few data points (< 10)? The query should return results without errors, though anomaly scores may be less reliable (documented as expected behavior).
- What happens when the `flight_alerts` table grows very large over time? Queries should use time-range filters to remain performant, and a retention policy should eventually age out old alerts.
- What happens when the Fabric workspace "skynav" does not exist? Provisioning should fail with a clear error indicating the workspace must be created first.
- What happens when a shared access policy is deleted while the simulator or Eventstream is running? The affected component should log an authentication error and not crash.

## Requirements *(mandatory)*

### Functional Requirements

#### Infrastructure Provisioning

- **FR-001**: System MUST register the Microsoft.EventHub resource provider on the Azure subscription (ME-MngEnvMCAP294737-frgisber-1) if not already registered.
- **FR-002**: System MUST create an Azure Event Hub namespace "skynav-eventhub-ns" with Standard SKU in the SKYNAV resource group, region francecentral.
- **FR-003**: System MUST create an Event Hub "balloon-telemetry" within the namespace, configured with 4 partitions and 24-hour message retention.
- **FR-004**: System MUST create a shared access policy "simulator-send" on the Event Hub with Send permission only, for use by the Python IoT simulator.
- **FR-005**: System MUST create a shared access policy "fabric-listen" on the Event Hub with Listen permission only, for use by the Fabric Eventstream consumer.
- **FR-006**: System MUST create a Fabric Eventhouse named "skynav-eventhouse" in the "skynav" Fabric workspace.
- **FR-007**: System MUST create a KQL database named "skynav-db" within the "skynav-eventhouse" Eventhouse.
- **FR-008**: System MUST configure a Fabric Eventstream that routes messages from the "balloon-telemetry" Event Hub (using the "fabric-listen" policy) to the `balloon_telemetry` table in the Eventhouse, using the "TelemetryMapping" JSON mapping.
- **FR-009**: All Azure provisioning MUST be automatable via Azure CLI (`az`) commands, with no portal-only steps for Azure resources.
- **FR-010**: All credentials (Event Hub connection strings, Fabric endpoints) MUST be stored in environment variables with the `SKYNAV_` prefix — no hardcoded secrets in any script, configuration, or query artifact.

#### KQL Data Platform

- **FR-011**: System MUST provide a `balloon_telemetry` table with 14 columns: balloon_id (string), timestamp (datetime), latitude (real), longitude (real), altitude_m (real), heading_deg (real), speed_kmh (real), wind_speed_kmh (real), wind_direction_deg (real), temperature_c (real), propane_level_pct (real), passenger_count (int), flight_phase (string), pilot_name (string).
- **FR-012**: System MUST provide a `weather_observations` table that stores regional weather data including observation timestamp, location coordinates, ambient temperature, humidity, atmospheric pressure, wind speed, and wind direction.
- **FR-013**: System MUST provide a `flight_alerts` table that stores generated alerts including alert_id (string), balloon_id (string), timestamp (datetime), alert_type (string), severity (string), message (string), and metric_value (real).
- **FR-014**: Column names in the `balloon_telemetry` table MUST exactly match the Pydantic model field names used by the IoT simulator (data contract alignment per Constitution Principle III).
- **FR-015**: System MUST provide a JSON ingestion mapping "TelemetryMapping" on `balloon_telemetry` that maps all 14 JSON fields from the IoT simulator TelemetryPayload to the corresponding table columns.
- **FR-016**: System MUST ingest telemetry from Azure Event Hubs into `balloon_telemetry` via the Fabric Eventstream pipeline with near real-time latency (records queryable within 30 seconds of emission).
- **FR-017**: System MUST provide KQL update policies on `balloon_telemetry` that automatically evaluate incoming records and write alert records to `flight_alerts` when threshold conditions are met.
- **FR-018**: System MUST provide a fleet position tracking query that returns the latest known record for each active balloon (one row per balloon_id with the most recent timestamp).
- **FR-019**: System MUST provide time-series aggregation queries that summarize telemetry into 5-minute bins, computing averages and min/max for key metrics per balloon.
- **FR-020**: System MUST provide anomaly detection queries using `series_decompose_anomalies` on altitude and temperature series to flag statistically significant deviations.
- **FR-021**: System MUST provide alert generation that detects out-of-bounds conditions — propane below 15%, altitude above 1500m, wind speed above 30 km/h, temperature outside -10°C to 45°C — and writes structured records to `flight_alerts`.
- **FR-022**: Alert records MUST include a severity level ("info", "warning", "critical") and queries MUST support filtering by severity and time range.
- **FR-023**: Alert generation MUST include duplicate suppression — the same alert type for the same balloon within a 10-minute suppression window MUST NOT produce repeated alerts.
- **FR-024**: System MUST provide a correlation query that joins `balloon_telemetry` with `weather_observations` on 10-minute time bins and geographic proximity.
- **FR-025**: All KQL queries MUST use time-range filters to ensure consistent performance as data volumes grow.
- **FR-026**: All KQL table and mapping definitions MUST be expressed as `.create table` and `.create table ingestion json mapping` management commands, automatable via Kusto management tools.

### Key Entities

- **Event Hub Namespace**: An Azure messaging container ("skynav-eventhub-ns") in the SKYNAV resource group that hosts the Event Hub. Standard SKU provides partitioning, consumer groups, and shared access policies.
- **Event Hub**: The "balloon-telemetry" messaging endpoint with 4 partitions and 24-hour retention that receives JSON telemetry from the IoT simulator and delivers it to Fabric Eventstream.
- **Shared Access Policy**: A named permission grant on the Event Hub. "simulator-send" grants Send-only access for the IoT simulator. "fabric-listen" grants Listen-only access for the Fabric Eventstream consumer.
- **Fabric Eventhouse**: The "skynav-eventhouse" Real-Time Intelligence resource in the "skynav" Fabric workspace that hosts the KQL database and tables.
- **KQL Database**: The "skynav-db" database within the Eventhouse that contains all tables, mappings, update policies, and queries.
- **Balloon Telemetry Record**: A single telemetry data point from a balloon, containing 14 fields covering identity (balloon_id, pilot_name), position (latitude, longitude, altitude_m), movement (heading_deg, speed_kmh), environment (wind_speed_kmh, wind_direction_deg, temperature_c), status (propane_level_pct, passenger_count, flight_phase), and timing (timestamp).
- **Weather Observation**: A regional weather measurement from an external source, capturing ambient conditions at a specific location and time. Used for correlation analysis with balloon telemetry.
- **Flight Alert**: A system-generated safety alert triggered when a balloon's metrics exceed defined thresholds. Contains alert_id, balloon_id, timestamp, alert_type (low_propane, high_altitude, high_wind, abnormal_temperature), severity, message, and metric_value.
- **Eventstream**: A Fabric Real-Time Intelligence pipeline that connects the Azure Event Hub source to the Eventhouse destination, applying JSON mapping during ingestion.
- **Ingestion Mapping**: The "TelemetryMapping" JSON mapping that defines how IoT simulator JSON fields map to `balloon_telemetry` table columns.

## Assumptions

- The Azure subscription (ME-MngEnvMCAP294737-frgisber-1) and resource group (SKYNAV in francecentral) already exist before provisioning begins.
- The Fabric workspace "skynav" already exists; this feature creates resources within it but does not create the workspace itself.
- The IoT simulator (feature 001) is operational and can emit telemetry to Azure Event Hubs once the Event Hub is provisioned.
- The user account (flthibau@MngEnvMCAP294737.onmicrosoft.com) has sufficient permissions for Azure resource provisioning (Contributor role on the resource group) and Fabric workspace administration.
- The `weather_observations` table will be populated by an external weather data source (e.g., MCP server geospatial tools or manual ingestion); the Eventstream pipeline for weather data is not in scope for this feature, but the table schema and correlation queries are.
- Alert thresholds (propane < 15%, altitude > 1500m, wind > 30 km/h, temperature outside -10°C to 45°C) represent reasonable safety defaults based on hot air balloon operating norms.
- The Fabric Eventhouse supports KQL functions required for anomaly detection (`series_decompose_anomalies`) and time-series aggregations (`summarize`, `bin`).
- A single Eventhouse instance is sufficient for the anticipated data volume during the hackathon demo.
- Azure CLI (`az`) is installed and authenticated on the operator's machine for infrastructure provisioning.
- Fabric Eventhouse and Eventstream configuration may require portal interaction or Fabric REST APIs; these are documented as manual steps where CLI automation is not available.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### Infrastructure

- **SC-001**: The Microsoft.EventHub provider is in "Registered" state on the Azure subscription.
- **SC-002**: The Event Hub namespace "skynav-eventhub-ns" exists in the SKYNAV resource group (francecentral) with Standard SKU and is accessible.
- **SC-003**: The Event Hub "balloon-telemetry" exists with 4 partitions and 24-hour retention, accepting messages from the IoT simulator.
- **SC-004**: Both shared access policies ("simulator-send" with Send, "fabric-listen" with Listen) exist and their connection strings are retrievable.
- **SC-005**: The Fabric Eventhouse "skynav-eventhouse" exists in the "skynav" workspace with the "skynav-db" KQL database operational.
- **SC-006**: The Fabric Eventstream is in "Running" state, routing Event Hub messages to the `balloon_telemetry` table.
- **SC-007**: An operator can provision the complete Azure infrastructure via CLI commands within 15 minutes following the provisioning documentation.

#### Data Platform

- **SC-008**: Telemetry records emitted by the IoT simulator are queryable in the Eventhouse within 30 seconds of emission, with zero field loss or type mismatches.
- **SC-009**: The fleet position query returns exactly one row per actively transmitting balloon, with the most recent data, completing in under 2 seconds for a fleet of up to 20 balloons.
- **SC-010**: Time-series aggregation queries produce correct 5-minute bin summaries — verified by comparison against raw data for at least 3 bins per balloon.
- **SC-011**: Anomaly detection correctly flags known anomalous events (e.g., emergency scenario altitude drops) while producing zero false positives on normal flight data within the test dataset.
- **SC-012**: KQL update policies generate alert records in `flight_alerts` within 60 seconds of a threshold breach, with correct severity, alert type, and triggering value.
- **SC-013**: No duplicate alerts are generated for the same ongoing condition within the 10-minute suppression window.
- **SC-014**: All KQL queries complete within 5 seconds when operating on up to 1 hour of telemetry data from a fleet of 10 balloons.
- **SC-015**: The correlation query successfully joins telemetry with weather observations, returning enriched records for at least 90% of balloon data points that have a weather observation within the time and proximity window.
- **SC-016**: Zero hardcoded secrets exist in any provisioning script, Eventhouse configuration, Eventstream pipeline definition, or KQL query artifact.
