# Research: Activator/Reflex Rules for Real-Time Balloon Monitoring

**Feature**: 003-activator-rules | **Date**: 2025-07-18 | **Phase**: 0

## R1: Fabric Activator/Reflex Rule Engine Architecture

**Question**: How do Fabric Activator/Reflex rules evaluate conditions against Eventhouse data, and what is the execution model?

**Decision**: Use Fabric Real-Time Intelligence Activator (formerly Data Activator / Reflex) with rules bound directly to the `balloon_telemetry` Eventhouse table via an Eventstream or KQL queryset. Each rule defines a condition expression evaluated on incoming telemetry events, with configurable action destinations.

**Rationale**: Fabric Activator is the native event-driven rule engine in Microsoft Fabric RTI. It operates on a streaming evaluation model — rules are evaluated as new records arrive in the monitored table. This eliminates the need for custom polling logic and provides built-in support for action destinations (Teams, Power BI, custom webhooks, email). The evaluation latency target of < 30 seconds (SC-002 through SC-006) aligns with Fabric Activator's documented processing window.

**Alternatives Considered**:
- **Custom Azure Functions triggered by Event Grid**: Higher development effort, requires managing compute infrastructure, no built-in action destination framework. Rejected for unnecessary complexity.
- **KQL continuous export with alert logic**: Does not provide real-time evaluation — batch-oriented with minutes-level latency. Rejected for latency constraints.
- **Stream Analytics jobs**: Separate Azure service outside Fabric ecosystem, adding operational overhead. Rejected to stay within Fabric RTI.

---

## R2: Sustained Condition Evaluation (Window Logic)

**Question**: How should sustained-duration logic (30s for wind, 15s for descent) be implemented in Activator rules, given that telemetry arrives every ~5 seconds?

**Decision**: Use time-window aggregation within the Activator rule condition. For the Strong Wind rule, evaluate whether `wind_speed_kmh > 25` holds true across all telemetry records within a trailing 30-second window. For Rapid Descent, compute the altitude delta across a trailing 15-second window and verify sustained descent > 3 m/s. The window is timestamp-based (not record-count-based) per FR-021.

**Rationale**: FR-021 explicitly requires timestamp-based evaluation. With 5-second telemetry intervals, a 30-second window contains ~6 records, and a 15-second window contains ~3 records. Using timestamps rather than record counts handles data gaps correctly: if a telemetry gap exceeds the sustained window duration, the counter resets automatically because no records fall within the window.

**Implementation Pattern** (KQL condition):
```kql
// Strong Wind: All records in trailing 30s window exceed threshold
balloon_telemetry
| where timestamp > ago(30s)
| summarize
    min_wind = min(wind_speed_kmh),
    record_count = count()
  by balloon_id
| where min_wind > 25 and record_count >= 3
```

```kql
// Rapid Descent: Altitude delta over 15s window shows sustained descent
balloon_telemetry
| where timestamp > ago(15s)
| summarize
    first_alt = arg_min(timestamp, altitude_m),
    last_alt = arg_max(timestamp, altitude_m),
    time_span = max(timestamp) - min(timestamp),
    record_count = count()
  by balloon_id
| extend vertical_speed = (last_alt - first_alt) / (time_span / 1s)
| where vertical_speed < -3.0 and record_count >= 2
```

**Alternatives Considered**:
- **Record-count-based windows** (e.g., "6 consecutive records"): Fails when data gaps occur — 6 records spanning 5 minutes would incorrectly trigger. Explicitly rejected by FR-021.
- **Tumbling windows instead of sliding**: Would miss conditions that span window boundaries. Sliding windows provide continuous evaluation.

---

## R3: Fabric IQ Ontology Integration Within Activator Rules

**Question**: How do Activator rules query the Fabric IQ ontology to enrich alert payloads with entity data (Balloon, Pilot, Site, RestrictedZone)?

**Decision**: Activator rules enrich payloads by executing inline KQL queries against the IQ ontology within the rule action's data transformation step. The enrichment queries join the triggering telemetry record with IQ entity tables using the appropriate key (e.g., `balloon_id` → Balloon entity, then Balloon → Pilot via PilotBalloonCertification junction). If IQ ontology tables are unavailable, the enrichment step returns null/empty fields, and the alert dispatches with raw telemetry data plus an `enrichment_status: "unavailable"` flag (FR-014).

**Rationale**: Fabric IQ ontology entities are queryable via KQL within the same Fabric workspace. This allows enrichment as a data transformation step within the Activator rule pipeline, avoiding external API calls. The inline approach keeps latency minimal and avoids additional authentication/networking overhead. The graceful degradation pattern (FR-014) is implemented via `left outer join` — if the ontology table returns no rows, the alert still fires with null enrichment fields.

**Enrichment Queries Per Rule**:
| Rule | IQ Entity | Join Key | Enriched Fields |
|------|-----------|----------|-----------------|
| Strong Wind | Pilot (via PilotBalloonCertification) | `balloon_id` | pilot_name, certification_level |
| Low Propane | Site | geo-proximity filter | nearest 3 sites: name, coordinates, elevation, facilities |
| Restricted Zone | RestrictedZone | geo-distance < 2km | zone_id, boundary, altitude_limits, active_periods |
| Rapid Descent | Balloon | `balloon_id` | registration, envelope_volume, max_payload |
| Low Battery | Flight (context) | `balloon_id` + active flight | flight_hours, departure_time |

**Alternatives Considered**:
- **External REST API calls to IQ ontology**: Adds latency and network dependency. Rejected for simplicity and performance.
- **Pre-materialized enrichment views**: Would require maintaining materialized views that could become stale. Rejected for data freshness concerns.
- **Post-dispatch enrichment (enrich after notification)**: Defeats the purpose — notifications would arrive without context. Rejected by spec requirements (FR-009 through FR-013).

---

## R4: Action Destination Configuration

**Question**: How should each rule's action destination be configured (Teams, Power BI, Webhook, Email)?

**Decision**: Configure action destinations as follows:

| Rule | Destination | Configuration |
|------|-------------|---------------|
| Strong Wind | Microsoft Teams (Adaptive Card) | Teams incoming webhook URL stored in `SKYNAV_TEAMS_WEBHOOK_URL` |
| Low Propane | Power BI Streaming Dataset | Power BI push URL stored in `SKYNAV_POWERBI_PUSH_URL` |
| Restricted Zone | Webhook POST (SkyNav MCP) | MCP endpoint stored in `SKYNAV_MCP_WEBHOOK_URL` |
| Rapid Descent | Microsoft Teams (Adaptive Card, critical) | Same Teams webhook as Strong Wind; card template uses critical-priority styling |
| Low Battery | Email + Teams | SMTP config via `SKYNAV_SMTP_*` vars; Teams as fallback |

**Rationale**: Each destination type is natively supported by Fabric Activator. Connection strings and URLs are externalized as environment variables with `SKYNAV_` prefix per Constitution Principle II and FR-024. The Rapid Descent and Strong Wind rules share the same Teams channel (operations channel) but use different Adaptive Card templates with distinct severity styling.

**Alternatives Considered**:
- **Single unified notification hub**: Would add abstraction layer complexity without clear benefit for 5 rules. Rejected for simplicity.
- **Azure Logic Apps as intermediary**: Adds latency and an external service dependency. Rejected — Fabric Activator has native action destinations.

---

## R5: Duplicate Suppression Mechanism

**Question**: How should duplicate suppression work to prevent alert fatigue (FR-020)?

**Decision**: Use a per-rule, per-balloon suppression window of 10 minutes (configurable). After a rule fires for a specific balloon, the same rule for the same balloon will not fire again within the suppression window, regardless of whether the condition persists. The suppression is implemented via the Activator rule's built-in "don't alert again for" (cooldown) setting.

**Rationale**: Fabric Activator provides a native suppression/cooldown mechanism. The 10-minute default (per spec assumptions) balances alert fatigue prevention with timely re-notification for genuinely recurring conditions. Per-balloon scoping ensures that suppression for balloon B-001 does not suppress alerts for B-002.

**Configuration**:
```json
{
  "suppression": {
    "window_minutes": 10,
    "scope": "per_balloon_id",
    "configurable": true,
    "env_var": "SKYNAV_ALERT_SUPPRESSION_MINUTES"
  }
}
```

**Alternatives Considered**:
- **State-based suppression (only alert on state transitions)**: More complex to implement; would miss cases where the condition resolves and recurs. Rejected for implementation complexity.
- **Exponential backoff suppression**: Over-engineered for the use case. Rejected for simplicity.

---

## R6: battery_pct Schema Extension Strategy

**Question**: How should the `battery_pct` field be added across all layers while maintaining backward compatibility (FR-007, FR-008)?

**Decision**: Add `battery_pct` as an optional field with a default value across all layers:

| Layer | Change | Default | Backward Compatibility |
|-------|--------|---------|----------------------|
| **Python (Pydantic)** | Add `battery_pct: float \| None = None` to `TelemetryPayload` | `None` | Existing code that doesn't set it gets `None`; Low Battery rule skips `None` values |
| **KQL (Eventhouse)** | `.alter-merge table balloon_telemetry (battery_pct: real)` | `null` (KQL default for new columns) | Existing rows have `null`; new rows with 14-field payloads have `null` |
| **KQL (Mapping)** | Add JSONPath `$.battery_pct` to `TelemetryMapping` | Null if absent in JSON | Mapping gracefully handles missing field |
| **TypeScript (Zod)** | Add `battery_pct: z.number().min(0).max(100).optional()` | `undefined` | Optional field; existing consumers unaffected |
| **React** | Add `battery_pct?: number` to telemetry interface | `undefined` | Optional field; UI shows "N/A" if absent |
| **Fabric IQ** | No change needed | — | Battery is telemetry, not ontology |

**Rationale**: Using optional/nullable fields across all layers ensures zero breaking changes. Existing 14-field telemetry records from pre-extension simulators are ingested without error. The Low Battery rule (FR-008) checks for `null` before evaluating the threshold. Constitution Principle III requires all layer changes in the same PR.

**Python Model Change**:
```python
class TelemetryPayload(BaseModel):
    # ... existing 14 fields ...
    battery_pct: float | None = Field(
        default=None,
        ge=0.0,
        le=100.0,
        description="Onboard battery percentage (0-100). None if sensor not equipped."
    )
```

**Validator Addition**:
```python
@model_validator(mode="after")
def _validate_battery_range(self) -> Self:
    if self.battery_pct is not None and not (0.0 <= self.battery_pct <= 100.0):
        raise ValueError("battery_pct must be between 0 and 100")
    return self
```

**Alternatives Considered**:
- **Required field with default 100%**: Would mask genuine "no sensor" cases as "full battery." Rejected for data integrity.
- **Separate `battery_telemetry` table**: Over-normalized for a single field. Rejected for simplicity — aligns with existing flat telemetry model.
- **Integer percentage (0-100)**: Less precise than float for gradual discharge curves. Rejected; `float` aligns with `propane_level_pct` precedent.

---

## R7: Geo-Distance Calculation for Restricted Zone Proximity

**Question**: How should the restricted zone proximity (< 2 km) be computed within Activator rules (FR-004)?

**Decision**: Use the KQL `geo_distance_2points()` function to compute the great-circle distance between the balloon's GPS coordinates and each restricted zone's centroid or nearest boundary point. The calculation occurs within the Activator rule's condition expression.

**Rationale**: KQL's `geo_distance_2points()` is a native built-in function that computes accurate geodesic distances in meters. This is already used in Feature 002 for weather correlation (R8 in 002 research.md). For the Loire Valley geography (~47°N), the great-circle approximation is sufficiently accurate for 2 km proximity thresholds.

**KQL Pattern**:
```kql
// Join telemetry with restricted zones and compute distance
balloon_telemetry
| join kind=inner (
    iq_restricted_zones
    | where is_active == true
    | where active_start <= now() and active_end >= now()
) on $left.dummy == $right.dummy  // cross join
| extend distance_m = geo_distance_2points(
    longitude, latitude,
    zone_centroid_lon, zone_centroid_lat
)
| where distance_m < 2000  // 2 km threshold
```

**Alternatives Considered**:
- **Polygon containment check (`geo_point_in_polygon`)**: More precise but computationally expensive for every telemetry record. Rejected as overkill for a 2 km proximity warning (centroid distance sufficient for early warning).
- **Pre-computed distance lookup table**: Would become stale if restricted zones change. Rejected for data freshness.

---

## R8: Graceful Degradation When IQ Ontology Unavailable

**Question**: How should rules behave when the IQ ontology is temporarily unavailable (FR-014)?

**Decision**: Implement a try-enrich-or-fallback pattern. Each rule's enrichment step uses a `left outer join` with the IQ ontology table. If the join returns no rows (ontology unavailable or entity not found), the alert is still dispatched with:
1. All raw telemetry data from the triggering record
2. An `enrichment_status` field set to `"unavailable"` or `"not_found"`
3. Null values for enrichment-specific fields

**Rationale**: FR-014 is explicit: "alerts MUST NOT be silently dropped." The `left outer join` pattern naturally handles unavailability — if the right side produces no rows, the left side (telemetry) still flows through. The `enrichment_status` flag enables downstream consumers (Teams cards, webhooks) to display appropriate messaging like "Pilot information unavailable — IQ ontology offline."

**Alert Payload with Degradation**:
```json
{
  "alert_type": "strong_wind",
  "balloon_id": "B-001",
  "wind_speed_kmh": 28.5,
  "latitude": 47.413,
  "longitude": 0.985,
  "enrichment_status": "unavailable",
  "pilot_name": null,
  "certification_level": null,
  "_enrichment_note": "IQ ontology was unreachable during enrichment"
}
```

**Alternatives Considered**:
- **Retry with exponential backoff**: Adds latency to alert delivery; could delay critical alerts. Rejected for safety-critical rules.
- **Cache last-known ontology data**: Adds state management complexity. May be considered as a future enhancement but not in initial implementation.
- **Drop alert if enrichment fails**: Explicitly forbidden by FR-014.

---

## R9: Adaptive Card Template Design

**Question**: What Adaptive Card schema version and structure should be used for Teams notifications (FR-015, FR-018, FR-019)?

**Decision**: Use Adaptive Card schema version 1.5 (compatible with Microsoft Teams) with the following template structure:
- **Header**: Rule name + severity badge (critical/warning/info)
- **Body**: Key metrics in a FactSet, enriched entity data in a Container
- **Actions**: "View in Dashboard" link, "Acknowledge" button (if applicable)
- **Styling**: Critical alerts use `attention` style (red accent); warnings use `warning` style (yellow accent); maintenance uses `default` style

**Rationale**: Adaptive Cards v1.5 is the latest version fully supported by Microsoft Teams. The FactSet element provides clean key-value display for telemetry metrics. Separating the header/body/actions follows Teams notification UX best practices. The severity-based styling ensures critical alerts (Rapid Descent) visually stand out from routine maintenance notifications (Low Battery).

**Alternatives Considered**:
- **Plain text messages**: No structured layout; poor readability for multi-field alerts. Rejected for UX quality.
- **Adaptive Card v1.3**: Supported but lacks `style` property on containers for severity-based theming. Rejected for visual richness.
- **Custom HTML email for all notifications**: Not supported by Teams; email used only for Low Battery as secondary channel.

---

## R10: Deployment Strategy for Activator Rules

**Question**: Should Activator rules be deployed via the Fabric portal UI, REST API, or infrastructure-as-code?

**Decision**: Hybrid approach — version rule definitions as JSON configuration files in `src/activator/rules/` and deploy via the Fabric portal with the JSON definitions as reference. Adaptive Card templates are versioned in `src/activator/templates/`. Portal configuration steps are documented in `quickstart.md` with screenshots and exact parameter values.

**Rationale**: Fabric Activator rules are currently configured through the Fabric portal or via the Fabric REST API. While full infrastructure-as-code deployment (Terraform/Bicep) is not yet mature for Activator rules, versioning the rule definitions as JSON ensures reproducibility and code review. This mirrors the hybrid approach used for Feature 002 (KQL scripts versioned, portal config documented). The quickstart guide ensures a new operator can deploy all 5 rules within 45 minutes (SC-011).

**Alternatives Considered**:
- **Pure portal configuration (no versioned files)**: Not reproducible; configuration could drift. Rejected for auditability.
- **Full Terraform/Bicep automation**: Fabric Activator Terraform provider support is limited. Rejected for current maturity level.
- **Fabric REST API scripted deployment**: Possible but adds scripting complexity. Consider as future improvement once API stabilizes.

---

## R11: Power BI Streaming Dataset Schema

**Question**: What schema should the Power BI streaming dataset use for Low Propane alerts?

**Decision**: Create a Power BI streaming (push) dataset with the following schema:

| Column | Type | Source |
|--------|------|--------|
| `balloon_id` | Text | Telemetry |
| `timestamp` | DateTime | Telemetry |
| `propane_level_pct` | Number | Telemetry |
| `latitude` | Number | Telemetry |
| `longitude` | Number | Telemetry |
| `nearest_site_1_name` | Text | IQ Site entity |
| `nearest_site_1_distance_km` | Number | Computed |
| `nearest_site_2_name` | Text | IQ Site entity |
| `nearest_site_2_distance_km` | Number | Computed |
| `nearest_site_3_name` | Text | IQ Site entity |
| `nearest_site_3_distance_km` | Number | Computed |
| `enrichment_status` | Text | Enrichment pipeline |

**Rationale**: A flat schema (not nested JSON) is required for Power BI streaming datasets. The "nearest 3 sites" are denormalized into separate columns because Power BI streaming datasets don't support array types. The `enrichment_status` column enables dashboard filtering to distinguish enriched vs. degraded alerts.

**Alternatives Considered**:
- **Nested JSON arrays for sites**: Not supported by Power BI streaming datasets. Rejected for compatibility.
- **Separate streaming dataset per site**: Over-complex for 3 sites. Rejected for simplicity.

---

## R12: Environment Variables for Secrets and Configuration

**Question**: What environment variables are needed for this feature, following the `SKYNAV_` prefix convention (FR-024)?

**Decision**: Define the following environment variables:

| Variable | Purpose | Used By |
|----------|---------|---------|
| `SKYNAV_TEAMS_WEBHOOK_URL` | Teams incoming webhook for operations channel | Strong Wind, Rapid Descent, Low Battery rules |
| `SKYNAV_POWERBI_PUSH_URL` | Power BI streaming dataset push URL | Low Propane rule |
| `SKYNAV_MCP_WEBHOOK_URL` | SkyNav MCP agent webhook endpoint | Restricted Zone rule |
| `SKYNAV_SMTP_HOST` | SMTP server hostname | Low Battery email delivery |
| `SKYNAV_SMTP_PORT` | SMTP server port | Low Battery email delivery |
| `SKYNAV_SMTP_USERNAME` | SMTP authentication username | Low Battery email delivery |
| `SKYNAV_SMTP_PASSWORD` | SMTP authentication password | Low Battery email delivery |
| `SKYNAV_MAINTENANCE_EMAIL` | Recipient email for maintenance notifications | Low Battery rule |
| `SKYNAV_ALERT_SUPPRESSION_MINUTES` | Duplicate suppression window (default: 10) | All rules |
| `SKYNAV_FABRIC_WORKSPACE` | Fabric workspace name (default: "skynav") | Rule deployment |
| `SKYNAV_EVENTHOUSE_NAME` | Eventhouse database name | Rule source configuration |

**Rationale**: Follows Constitution Principle II (No Hardcoded Secrets). All sensitive values (webhook URLs, SMTP credentials) are externalized. Non-sensitive configuration (suppression window, workspace name) is also externalized for operational flexibility without code changes. The `SKYNAV_` prefix ensures namespace isolation.

**Alternatives Considered**:
- **Azure Key Vault references only**: Recommended for production but env vars needed for development/testing. Decision: use env vars in dev, Key Vault in production (documented in quickstart).
- **`.env` file with all settings**: Acceptable for development but MUST be in `.gitignore` per Constitution Principle II.

---

## R13: Infrastructure Provisioning Approach — Portal vs REST API

**Question**: Should Activator rules and infrastructure be provisioned via the Fabric portal UI, Fabric REST API, or infrastructure-as-code (Terraform/Bicep)?

**Decision**: Use the **Fabric portal as the primary provisioning interface** for Activator rules, with versioned JSON/KQL configuration files as the reproducibility and code-review layer. The Fabric REST API is used for validation scripts only (health checks, test payload delivery). Full IaC (Terraform/Bicep) is not used for Activator rule creation.

**Rationale**: Fabric Activator is currently a preview/GA-transitioning feature with evolving REST API surface. The portal provides the most stable and complete provisioning experience for:

1. **Data source connections** — Connecting Activator to the Eventhouse `balloon_telemetry` table is a portal wizard step with visual validation of the connection health.
2. **Rule condition authoring** — The Activator rule editor provides inline KQL validation, sample data preview, and condition testing that is not available via REST API alone.
3. **Action destination wiring** — Teams webhook, Power BI streaming, and HTTP webhook destinations are configured via portal dropdowns with built-in URL validation.
4. **Suppression window configuration** — The "don't alert again for" cooldown is a portal setting tied to each rule.

The versioned JSON files in `src/activator/rules/` serve as the **source-of-truth reference** for code review, auditability, and disaster recovery. If a rule needs to be recreated, an operator follows the quickstart guide using the JSON definition as input.

| Component | Provisioning Method | Validation Method |
|-----------|---------------------|-------------------|
| Activator data source connection | Fabric portal | Portal: verify "Connected" status; Test: query returns rows |
| Teams incoming webhook | Teams admin portal (channel settings) | `Invoke-RestMethod -Method POST` with test Adaptive Card |
| Power BI streaming dataset | Power BI portal (Streaming dataset wizard) | `Invoke-RestMethod -Method POST` with test row |
| HTTP webhook endpoint (SkyNav Agent) | Pre-existing endpoint configuration | `Invoke-RestMethod -Method POST` with test JSON payload |
| 5 Activator rules | Fabric portal (one per rule) | Portal: verify "Active" status; Simulator: trigger test scenario |
| KQL schema extension (`battery_pct`) | KQL queryset in portal | `.show table balloon_telemetry` confirms column |

**Provisioning Order**:
1. Teams webhook connector (independent — Teams admin)
2. Power BI streaming dataset (independent — Power BI portal)
3. SkyNav Agent webhook verification (independent — existing endpoint)
4. KQL schema extension (Eventhouse portal — depends on spec 002)
5. Activator data source connection (Fabric portal — depends on spec 002)
6. 5 Activator rules (Fabric portal — depends on steps 1-5)

**Alternatives Considered**:
- **Fabric REST API scripted deployment**: Partially possible but the Activator REST API surface for rule CRUD is still evolving. Risk of API breaking changes during preview-to-GA transition. Rejected for stability — portal is the supported path.
- **Full Terraform/Bicep automation**: No Terraform provider for Fabric Activator exists. Bicep support for Fabric items is limited to workspaces and capacities, not individual Activator rules. Rejected for ecosystem maturity.
- **PowerShell automation via `Invoke-FabricRestMethod`**: Possible but undocumented for Activator items specifically. Consider as a future enhancement once the API stabilizes.

---

## R14: Microsoft Teams Webhook Connector Setup and Lifecycle

**Question**: How should the Teams incoming webhook be provisioned, and what is the lifecycle for webhook URL management?

**Decision**: Create a Teams incoming webhook connector in the SkyNav operations channel. The webhook URL is stored in `SKYNAV_TEAMS_WEBHOOK_URL` and used by both Strong Wind and Rapid Descent rules (different Adaptive Card templates, same destination channel). Low Battery also uses this webhook as one of its destinations.

**Setup Steps** (documented in quickstart.md):
1. Navigate to the SkyNav operations channel in Microsoft Teams
2. Channel Settings → Connectors → Incoming Webhook
3. Name the connector "SkyNav Activator Alerts"
4. Upload the SkyNav logo as the connector icon
5. Copy the generated webhook URL
6. Store the URL in `SKYNAV_TEAMS_WEBHOOK_URL` environment variable
7. Validate with a test POST:

```powershell
$body = @{
    type = "message"
    attachments = @(@{
        contentType = "application/vnd.microsoft.card.adaptive"
        content = @{
            '$schema' = "http://adaptivecards.io/schemas/adaptive-card.json"
            type = "AdaptiveCard"
            version = "1.5"
            body = @(@{
                type = "TextBlock"
                text = "SkyNav webhook test — $(Get-Date -Format 'o')"
                weight = "Bolder"
            })
        }
    })
} | ConvertTo-Json -Depth 10

Invoke-RestMethod -Uri $env:SKYNAV_TEAMS_WEBHOOK_URL -Method POST -Body $body -ContentType "application/json"
```

**Lifecycle Considerations**:
- **URL expiration**: Teams incoming webhooks are valid for 60 days by default (configurable). Set a calendar reminder to rotate.
- **URL rotation**: Update `SKYNAV_TEAMS_WEBHOOK_URL` in the environment/Key Vault. No Activator rule reconfiguration needed unless the URL is hardcoded in the rule (it should not be — externalized per FR-006).
- **Rate limits**: Teams incoming webhooks support up to 4 messages per second. With 20 balloons and 10-minute suppression, worst case is 10 alerts/minute — well within limits.
- **Channel change**: If the operations channel changes, create a new webhook in the new channel and update the environment variable.

**Alternatives Considered**:
- **Workflow (Power Automate) connector**: More complex setup; adds a Power Automate dependency. Rejected for simplicity — incoming webhook is sufficient.
- **Bot Framework integration**: Over-engineered for one-way alert notifications. Rejected for scope.
- **Teams activity feed API (Graph)**: Requires Azure AD app registration and delegated permissions. Rejected for operational complexity.

---

## R15: Power BI Streaming Dataset Provisioning

**Question**: How should the Power BI streaming dataset be created and connected to the Low Propane Activator rule?

**Decision**: Create a Push streaming dataset in the Power BI service portal within the "skynav" workspace. Use the REST API push URL as the `SKYNAV_POWERBI_PUSH_URL` environment variable. The Activator rule's action destination pushes enriched alert rows to this URL.

**Dataset Configuration**:
- **Type**: Push (enables both real-time tiles and historical data retention)
- **Historical data analysis**: Enabled (allows building reports on top of alert history)
- **Workspace**: skynav (same as Fabric workspace)
- **Name**: "SkyNav Propane Alerts"

**Schema** (flat — Power BI streaming doesn't support nested objects):

| Column | Power BI Type | Source |
|--------|--------------|--------|
| `balloon_id` | Text | Telemetry |
| `timestamp` | DateTime | Telemetry |
| `propane_level_pct` | Number | Telemetry |
| `latitude` | Number | Telemetry |
| `longitude` | Number | Telemetry |
| `pilot_name` | Text | Telemetry |
| `flight_phase` | Text | Telemetry |
| `nearest_site_1_name` | Text | IQ Site enrichment |
| `nearest_site_1_distance_km` | Number | Computed |
| `nearest_site_2_name` | Text | IQ Site enrichment |
| `nearest_site_2_distance_km` | Number | Computed |
| `nearest_site_3_name` | Text | IQ Site enrichment |
| `nearest_site_3_distance_km` | Number | Computed |
| `enrichment_status` | Text | Enrichment pipeline |

**Validation**:
```powershell
$rows = @(@{
    balloon_id = "B-TEST"
    timestamp = (Get-Date -Format "o")
    propane_level_pct = 18.5
    latitude = 47.413
    longitude = 0.985
    pilot_name = "Test Pilot"
    flight_phase = "cruising"
    nearest_site_1_name = "Amboise"
    nearest_site_1_distance_km = 3.2
    nearest_site_2_name = "Chenonceau"
    nearest_site_2_distance_km = 8.1
    nearest_site_3_name = "Tours"
    nearest_site_3_distance_km = 12.4
    enrichment_status = "enriched"
}) | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri $env:SKYNAV_POWERBI_PUSH_URL -Method POST -Body $rows -ContentType "application/json"
```

**Alternatives Considered**:
- **Streaming dataset (no historical)**: Cannot build reports or dashboards on historical propane alerts. Rejected for analysis capability.
- **Direct connection to Eventhouse `flight_alerts` table**: Power BI can query Eventhouse directly, but a streaming dataset provides real-time tile updates without query latency. Both approaches can coexist — the streaming dataset serves real-time dashboards while Eventhouse serves historical analysis.
