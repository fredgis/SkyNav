# SkyNav Activator/Reflex Rules

Real-time alert rules for hot air balloon fleet monitoring in Microsoft Fabric RTI.

## Overview

This feature configures 5 Activator/Reflex rules in the Fabric "skynav" workspace that monitor the `balloon_telemetry` Eventhouse table for safety-critical conditions. Each rule enriches its alert payload with Fabric IQ ontology data and dispatches to the appropriate action destination.

**Approach**: Portal-first configuration with version-controlled KQL conditions and JSON rule definitions as code review artifacts.

**Dependency**: Feature 002 (Eventhouse + `balloon_telemetry` table) must be operational.

## Rules

| # | Rule | Severity | Condition | Destination | IQ Entity |
|---|------|----------|-----------|-------------|-----------|
| 1 | Strong Wind Alert | Warning | `wind_speed_kmh > 25` sustained 30s | Teams Adaptive Card | Pilot |
| 2 | Low Propane Warning | Warning | `propane_level_pct < 20` | Power BI Streaming | Site |
| 3 | Restricted Zone Approach | Warning | `geo_distance < 2 km` from active zone | Webhook (SkyNav Agent) | RestrictedZone |
| 4 | Rapid Descent Critical | Critical | `vertical_speed < -3 m/s` sustained 15s | Teams Adaptive Card | Balloon |
| 5 | Low Battery Maintenance | Info | `battery_pct < 15` (null-safe) | Email + Teams | Flight |

## Directory Layout

```
src/activator/
├── README.md                          # This file
├── rules/
│   ├── README.md                      # Rule reference (severity, thresholds, IQ entities)
│   ├── strong-wind.kql                # KQL condition expression
│   ├── strong-wind.json               # Rule definition (version-controlled)
│   ├── low-propane.kql
│   ├── low-propane.json
│   ├── restricted-zone.kql
│   ├── restricted-zone.json
│   ├── rapid-descent.kql
│   ├── rapid-descent.json
│   ├── low-battery.kql
│   └── low-battery.json
└── templates/
    ├── strong-wind-card.json          # Teams Adaptive Card (warning)
    ├── rapid-descent-card.json        # Teams Adaptive Card (critical)
    └── low-battery-card.json          # Teams Adaptive Card (info)

src/kql/
├── schema-extension/
│   ├── add-battery-pct.kql            # .alter-merge for battery_pct column
│   └── update-mapping.kql            # Updated TelemetryMapping (15 fields)
└── enrichment/
    ├── enrich-pilot.kql               # Strong Wind → Pilot name, certification
    ├── enrich-sites.kql               # Low Propane → Nearest 3 landing sites
    ├── enrich-zones.kql               # Restricted Zone → Zone details
    ├── enrich-balloon.kql             # Rapid Descent → Balloon registration
    └── enrich-flight.kql              # Low Battery → Flight hours, ticket ref
```

## Environment Variables

All webhook URLs, tokens, and connection strings are sourced from `SKYNAV_*` environment variables. See `.env.template` at the repository root for the complete list. **No hardcoded secrets.**

| Variable | Used By | Description |
|----------|---------|-------------|
| `SKYNAV_TEAMS_WEBHOOK_URL` | Rules 1, 4, 5 | Teams incoming webhook connector URL |
| `SKYNAV_POWERBI_STREAMING_URL` | Rule 2 | Power BI streaming dataset push URL |
| `SKYNAV_AGENT_WEBHOOK_URL` | Rule 3 | SkyNav Agent HTTP endpoint |
| `SKYNAV_AGENT_WEBHOOK_TOKEN` | Rule 3 | Bearer token for Agent webhook |
| `SKYNAV_SMTP_HOST` | Rule 5 | SMTP server host |
| `SKYNAV_MAINTENANCE_EMAIL` | Rule 5 | Maintenance team email |
| `SKYNAV_ALERT_SUPPRESSION_MINUTES` | All rules | Suppression window (default: 10) |

## Infrastructure Provisioning

> **Status:** Pending — document portal steps as infrastructure is provisioned.

### Prerequisites

- [ ] Fabric workspace "skynav" exists
- [ ] Eventhouse `balloon_telemetry` table operational (spec 002)
- [ ] IoT simulator sending telemetry via Event Hub

### Components

1. **Activator Data Source** — Connection from Activator to `balloon_telemetry` via Eventstream
2. **Teams Webhook** — Incoming webhook on SkyNav operations channel
3. **Power BI Streaming Dataset** — 12-column dataset for Low Propane alerts
4. **SkyNav Agent Webhook** — HTTP endpoint for Restricted Zone alerts
