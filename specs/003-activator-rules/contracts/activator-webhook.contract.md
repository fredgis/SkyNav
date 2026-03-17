# Webhook Contract: SkyNav Agent Integration

**Feature**: 003-activator-rules | **Date**: 2026-03-16
**Rule**: `rule-restricted-zone` (Restricted Zone Approach Warning)
**Destination**: SkyNav MCP Agent HTTP endpoint

## Overview

The Restricted Zone Approach Activator rule sends a webhook POST to the SkyNav Agent endpoint when a balloon enters the 2 km proximity threshold of an active restricted zone. The agent uses this payload to compute automated reroute suggestions and notify the pilot.

## Endpoint

| Property | Value |
|----------|-------|
| **URL** | Value of `SKYNAV_AGENT_WEBHOOK_URL` environment variable |
| **Method** | POST |
| **Content-Type** | `application/json; charset=utf-8` |
| **Authentication** | Bearer token via `Authorization: Bearer ${SKYNAV_AGENT_WEBHOOK_TOKEN}` header |
| **Timeout** | 30 seconds |
| **Retry Policy** | Activator built-in: 3 attempts with exponential backoff (1s, 5s, 15s) |
| **Idempotency** | Consumer MUST handle duplicate `alert_id` values (at-least-once delivery) |

## Request Payload Schema

```json
{
  "$schema": "skynav-alert-v1",
  "alert_id": "string (UUID v4)",
  "alert_type": "restricted_zone_approach",
  "severity": "warning",
  "balloon_id": "string",
  "timestamp": "string (ISO-8601 UTC)",
  "trigger_timestamp": "string (ISO-8601 UTC)",
  "position": {
    "latitude": "number (decimal degrees, -90 to 90)",
    "longitude": "number (decimal degrees, -180 to 180)",
    "altitude_m": "number (meters above sea level, >= 0)"
  },
  "flight_phase": "string (enum: preflight | ascending | cruising | descending | landed)",
  "pilot_name": "string",
  "enrichment_status": "string (enum: enriched | unavailable | not_found)",
  "enrichment_data": {
    "zone_id": "string",
    "zone_name": "string | null",
    "zone_type": "string (enum: military | airport | temporary | permanent)",
    "distance_km": "number (km from balloon to zone centroid)",
    "altitude_floor_m": "number | null",
    "altitude_ceiling_m": "number | null",
    "controlling_authority": "string | null",
    "active_start": "string (ISO-8601 UTC) | null",
    "active_end": "string (ISO-8601 UTC) | null",
    "boundary_geojson": "object (GeoJSON Polygon) | null"
  },
  "rule_specific_data": {
    "distance_m": "number (meters, raw computed distance)",
    "proximity_threshold_m": "number (2000)",
    "heading_deg": "number (balloon heading at trigger time)",
    "speed_kmh": "number (balloon ground speed at trigger time)"
  }
}
```

## Example Request

```json
{
  "$schema": "skynav-alert-v1",
  "alert_id": "c3d4e5f6-a7b8-9012-cdef-234567890123",
  "alert_type": "restricted_zone_approach",
  "severity": "warning",
  "balloon_id": "B-003",
  "timestamp": "2026-03-16T10:45:22Z",
  "trigger_timestamp": "2026-03-16T10:45:18Z",
  "position": {
    "latitude": 47.432,
    "longitude": 0.698,
    "altitude_m": 520.0
  },
  "flight_phase": "cruising",
  "pilot_name": "Marie Dupont",
  "enrichment_status": "enriched",
  "enrichment_data": {
    "zone_id": "RZ-TOURS-CTR",
    "zone_name": "Tours Airport CTR",
    "zone_type": "airport",
    "distance_km": 1.73,
    "altitude_floor_m": 0.0,
    "altitude_ceiling_m": 1500.0,
    "controlling_authority": "Tours Approach (119.2 MHz)",
    "active_start": "2026-03-16T06:00:00Z",
    "active_end": "2026-03-16T22:00:00Z",
    "boundary_geojson": {
      "type": "Polygon",
      "coordinates": [[[0.67, 47.40], [0.73, 47.40], [0.73, 47.46], [0.67, 47.46], [0.67, 47.40]]]
    }
  },
  "rule_specific_data": {
    "distance_m": 1730,
    "proximity_threshold_m": 2000,
    "heading_deg": 45.0,
    "speed_kmh": 12.5
  }
}
```

## Example Request (Degraded — IQ Unavailable)

```json
{
  "$schema": "skynav-alert-v1",
  "alert_id": "d4e5f6a7-b8c9-0123-def0-345678901234",
  "alert_type": "restricted_zone_approach",
  "severity": "warning",
  "balloon_id": "B-003",
  "timestamp": "2026-03-16T10:45:22Z",
  "trigger_timestamp": "2026-03-16T10:45:18Z",
  "position": {
    "latitude": 47.432,
    "longitude": 0.698,
    "altitude_m": 520.0
  },
  "flight_phase": "cruising",
  "pilot_name": "Marie Dupont",
  "enrichment_status": "unavailable",
  "enrichment_data": {
    "zone_id": null,
    "zone_name": null,
    "zone_type": null,
    "distance_km": 1.73,
    "altitude_floor_m": null,
    "altitude_ceiling_m": null,
    "controlling_authority": null,
    "active_start": null,
    "active_end": null,
    "boundary_geojson": null
  },
  "rule_specific_data": {
    "distance_m": 1730,
    "proximity_threshold_m": 2000,
    "heading_deg": 45.0,
    "speed_kmh": 12.5
  }
}
```

## Expected Responses

| Status Code | Meaning | Activator Behavior |
|-------------|---------|-------------------|
| `200 OK` | Alert received and accepted | Success — no retry |
| `202 Accepted` | Alert queued for processing | Success — no retry |
| `400 Bad Request` | Malformed payload | Log error — no retry (payload issue) |
| `401 Unauthorized` | Invalid or expired bearer token | Log error — no retry (credential issue, requires manual fix) |
| `429 Too Many Requests` | Rate limited | Retry with backoff per `Retry-After` header |
| `500 Internal Server Error` | Server error | Retry per retry policy (3 attempts) |
| `502 Bad Gateway` / `503 Service Unavailable` | Temporary outage | Retry per retry policy (3 attempts) |

### Success Response Body

```json
{
  "status": "accepted",
  "alert_id": "c3d4e5f6-a7b8-9012-cdef-234567890123",
  "reroute_computed": true,
  "actions_taken": [
    "reroute_suggestion_generated",
    "pilot_notification_queued"
  ]
}
```

### Error Response Body

```json
{
  "status": "error",
  "alert_id": "c3d4e5f6-a7b8-9012-cdef-234567890123",
  "error_code": "ZONE_NOT_RECOGNIZED",
  "message": "Zone ID 'RZ-UNKNOWN' not found in agent zone database"
}
```

## Consumer Requirements

The SkyNav Agent endpoint MUST:

1. **Validate the `alert_id`** — Reject or deduplicate alerts with previously-seen `alert_id` values (at-least-once delivery guarantee from Activator).
2. **Handle degraded enrichment** — When `enrichment_status` is `unavailable`, use `rule_specific_data.distance_m` and `position` to compute reroute suggestions without zone boundary data.
3. **Respond within 30 seconds** — The Activator webhook timeout is 30 seconds. If processing takes longer, return `202 Accepted` and process asynchronously.
4. **Log all received alerts** — For audit trail and replay capability.
5. **Validate the bearer token** — Reject requests with invalid or missing `Authorization` headers.

## Validation Script

```powershell
# Test webhook endpoint with a sample restricted zone alert
$token = $env:SKYNAV_AGENT_WEBHOOK_TOKEN
$body = @{
    '$schema' = "skynav-alert-v1"
    alert_id = [guid]::NewGuid().ToString()
    alert_type = "restricted_zone_approach"
    severity = "warning"
    balloon_id = "B-TEST"
    timestamp = (Get-Date -Format "o")
    trigger_timestamp = (Get-Date).AddSeconds(-4).ToString("o")
    position = @{ latitude = 47.432; longitude = 0.698; altitude_m = 520.0 }
    flight_phase = "cruising"
    pilot_name = "Test Pilot"
    enrichment_status = "enriched"
    enrichment_data = @{
        zone_id = "RZ-TEST"
        zone_name = "Test Zone"
        zone_type = "temporary"
        distance_km = 1.5
        altitude_floor_m = 0
        altitude_ceiling_m = 1000
        controlling_authority = "Test Authority"
        active_start = (Get-Date -Format "o")
        active_end = (Get-Date).AddHours(6).ToString("o")
        boundary_geojson = $null
    }
    rule_specific_data = @{
        distance_m = 1500
        proximity_threshold_m = 2000
        heading_deg = 45.0
        speed_kmh = 12.5
    }
} | ConvertTo-Json -Depth 10

$headers = @{ Authorization = "Bearer $token" }
$response = Invoke-RestMethod -Uri $env:SKYNAV_AGENT_WEBHOOK_URL -Method POST -Body $body -ContentType "application/json" -Headers $headers
Write-Output "Response: $($response | ConvertTo-Json)"
```

## Security Considerations

- The webhook URL (`SKYNAV_AGENT_WEBHOOK_URL`) MUST be stored in an environment variable — never hardcoded (Constitution Principle II).
- Bearer token (`SKYNAV_AGENT_WEBHOOK_TOKEN`) MUST be stored in Azure Key Vault for production; environment variable for development.
- The endpoint SHOULD use HTTPS (TLS 1.2+) — plaintext HTTP endpoints MUST NOT be used in production.
- Alert payloads contain operational data (balloon positions, pilot names) — the endpoint MUST enforce appropriate access controls.
