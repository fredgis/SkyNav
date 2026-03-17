# Alert Payload Contracts

**Feature**: 003-activator-rules | **Date**: 2025-07-18

## Common Alert Envelope

All enriched alerts share this common envelope structure:

```json
{
  "$schema": "skynav-alert-v1",
  "alert_id": "uuid-v4",
  "alert_type": "strong_wind | low_propane | restricted_zone | rapid_descent | low_battery",
  "severity": "critical | warning | info",
  "balloon_id": "string",
  "timestamp": "ISO-8601 datetime (UTC)",
  "trigger_timestamp": "ISO-8601 datetime (UTC)",
  "position": {
    "latitude": "float (degrees)",
    "longitude": "float (degrees)",
    "altitude_m": "float (meters)"
  },
  "flight_phase": "preflight | ascending | cruising | descending | landed",
  "pilot_name": "string",
  "enrichment_status": "enriched | unavailable | not_found",
  "enrichment_data": { "/* rule-specific, see below */" },
  "rule_specific_data": { "/* rule-specific metrics */" }
}
```

---

## Strong Wind Alert Payload

**Destination**: Microsoft Teams (Adaptive Card via webhook)
**Trigger**: `wind_speed_kmh > 25` sustained for 30 seconds

```json
{
  "alert_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "alert_type": "strong_wind",
  "severity": "warning",
  "balloon_id": "B-001",
  "timestamp": "2025-07-18T14:32:15Z",
  "trigger_timestamp": "2025-07-18T14:32:10Z",
  "position": {
    "latitude": 47.413,
    "longitude": 0.985,
    "altitude_m": 450.0
  },
  "flight_phase": "cruising",
  "pilot_name": "Jean-Pierre Blanchard",
  "enrichment_status": "enriched",
  "enrichment_data": {
    "pilot_name_iq": "Jean-Pierre Blanchard",
    "certification_level": "Night-Flight Certified",
    "contact_phone": "+33-6-12-34-56-78",
    "contact_email": "jp.blanchard@skynav.fr"
  },
  "rule_specific_data": {
    "wind_speed_kmh": 28.5,
    "wind_direction_deg": 225.0,
    "sustained_duration_s": 30,
    "min_wind_in_window": 26.1,
    "max_wind_in_window": 31.2,
    "record_count_in_window": 6
  }
}
```

---

## Low Propane Alert Payload

**Destination**: Power BI Streaming Dataset (push)
**Trigger**: `propane_level_pct < 20`

```json
{
  "alert_id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "alert_type": "low_propane",
  "severity": "warning",
  "balloon_id": "B-002",
  "timestamp": "2025-07-18T15:10:45Z",
  "trigger_timestamp": "2025-07-18T15:10:40Z",
  "position": {
    "latitude": 47.325,
    "longitude": 1.070,
    "altitude_m": 380.0
  },
  "flight_phase": "cruising",
  "pilot_name": "Marie Dupont",
  "enrichment_status": "enriched",
  "enrichment_data": {
    "nearest_sites": [
      {
        "site_name": "Chenonceau",
        "latitude": 47.325,
        "longitude": 1.070,
        "elevation_m": 62.0,
        "facilities": "Open field, road access, parking",
        "distance_km": 0.5
      },
      {
        "site_name": "Amboise",
        "latitude": 47.413,
        "longitude": 0.985,
        "elevation_m": 55.0,
        "facilities": "Hangar, fuel depot, road access",
        "distance_km": 8.2
      },
      {
        "site_name": "Chaumont-sur-Loire",
        "latitude": 47.479,
        "longitude": 1.182,
        "elevation_m": 70.0,
        "facilities": "Open field, château grounds",
        "distance_km": 14.6
      }
    ]
  },
  "rule_specific_data": {
    "propane_level_pct": 18.3
  }
}
```

### Power BI Streaming Dataset (Flattened)

Power BI streaming datasets require flat schemas. The enriched alert is flattened to:

```json
[
  {
    "balloon_id": "B-002",
    "timestamp": "2025-07-18T15:10:45Z",
    "propane_level_pct": 18.3,
    "latitude": 47.325,
    "longitude": 1.070,
    "nearest_site_1_name": "Chenonceau",
    "nearest_site_1_distance_km": 0.5,
    "nearest_site_2_name": "Amboise",
    "nearest_site_2_distance_km": 8.2,
    "nearest_site_3_name": "Chaumont-sur-Loire",
    "nearest_site_3_distance_km": 14.6,
    "enrichment_status": "enriched"
  }
]
```

---

## Restricted Zone Approach Alert Payload

**Destination**: Webhook POST to SkyNav MCP agent (`SKYNAV_MCP_WEBHOOK_URL`)
**Trigger**: `geo_distance < 2 km` from active restricted zone

```json
{
  "alert_id": "c3d4e5f6-a7b8-9012-cdef-123456789012",
  "alert_type": "restricted_zone_approach",
  "severity": "warning",
  "balloon_id": "B-003",
  "timestamp": "2025-07-18T16:05:20Z",
  "trigger_timestamp": "2025-07-18T16:05:15Z",
  "position": {
    "latitude": 47.450,
    "longitude": 0.730,
    "altitude_m": 520.0
  },
  "flight_phase": "cruising",
  "pilot_name": "Antoine de Rozier",
  "enrichment_status": "enriched",
  "enrichment_data": {
    "zone_id": "RZ-TOURS-CTR",
    "zone_name": "Tours Airport Control Zone",
    "distance_km": 1.4,
    "boundary_coordinates": {
      "type": "Polygon",
      "coordinates": [[[0.68, 47.42], [0.78, 47.42], [0.78, 47.48], [0.68, 47.48], [0.68, 47.42]]]
    },
    "altitude_floor_m": 0,
    "altitude_ceiling_m": 1500,
    "active_start": "2025-07-18T06:00:00Z",
    "active_end": "2025-07-18T22:00:00Z",
    "controlling_authority": "Tours ATC"
  },
  "rule_specific_data": {
    "computed_distance_m": 1423.7
  }
}
```

---

## Rapid Descent Critical Alert Payload

**Destination**: Microsoft Teams (Critical-Priority Adaptive Card via webhook)
**Trigger**: `vertical_speed < -3 m/s` sustained for 15 seconds

```json
{
  "alert_id": "d4e5f6a7-b8c9-0123-defa-234567890123",
  "alert_type": "rapid_descent",
  "severity": "critical",
  "balloon_id": "B-001",
  "timestamp": "2025-07-18T17:22:05Z",
  "trigger_timestamp": "2025-07-18T17:22:00Z",
  "position": {
    "latitude": 47.413,
    "longitude": 0.985,
    "altitude_m": 280.0
  },
  "flight_phase": "descending",
  "pilot_name": "Jean-Pierre Blanchard",
  "enrichment_status": "enriched",
  "enrichment_data": {
    "registration": "F-GHIJ",
    "envelope_type": "Cameron A-210",
    "envelope_volume_m3": 2100.0,
    "max_payload_kg": 340.0,
    "max_passengers": 6
  },
  "rule_specific_data": {
    "vertical_speed_ms": -4.2,
    "altitude_start_m": 343.0,
    "altitude_end_m": 280.0,
    "sustained_duration_s": 15,
    "record_count_in_window": 3
  }
}
```

---

## Low Battery Maintenance Alert Payload

**Destination**: Email (`SKYNAV_MAINTENANCE_EMAIL`) + Microsoft Teams
**Trigger**: `battery_pct < 15` (null values skipped)

```json
{
  "alert_id": "e5f6a7b8-c9d0-1234-efab-345678901234",
  "alert_type": "low_battery",
  "severity": "info",
  "balloon_id": "B-002",
  "timestamp": "2025-07-18T18:45:30Z",
  "trigger_timestamp": "2025-07-18T18:45:25Z",
  "position": {
    "latitude": 47.325,
    "longitude": 1.070,
    "altitude_m": 100.0
  },
  "flight_phase": "descending",
  "pilot_name": "Marie Dupont",
  "enrichment_status": "enriched",
  "enrichment_data": {
    "flight_id": "FL-20250718-002",
    "flight_hours": 2.5,
    "departure_time": "2025-07-18T16:15:00Z",
    "maintenance_ticket_ref": "MT-B-002-20250718"
  },
  "rule_specific_data": {
    "battery_pct": 12.3
  }
}
```

### Email Template (Maintenance Ticket Format)

```text
Subject: [SkyNav Maintenance] Low Battery Alert — {balloon_id} — {maintenance_ticket_ref}

MAINTENANCE NOTIFICATION
========================
Ticket Reference: {maintenance_ticket_ref}
Priority: Low (Info)
Generated: {timestamp}

BALLOON DETAILS
---------------
Balloon ID: {balloon_id}
Battery Level: {battery_pct}%
Current Position: {latitude}°N, {longitude}°E at {altitude_m}m
Flight Phase: {flight_phase}
Pilot: {pilot_name}

FLIGHT CONTEXT
--------------
Flight ID: {flight_id}
Departure: {departure_time}
Flight Hours: {flight_hours}h

ACTION REQUIRED
---------------
Schedule battery inspection/replacement for balloon {balloon_id}.
Battery level has dropped below the 15% maintenance threshold.

---
SkyNav Fleet Management System
This is an automated notification. Do not reply to this email.
```

---

## Degraded Alert Payload (IQ Ontology Unavailable)

When the IQ ontology is unavailable (FR-014), alerts are dispatched with null enrichment fields:

```json
{
  "alert_id": "f6a7b8c9-d0e1-2345-fabc-456789012345",
  "alert_type": "strong_wind",
  "severity": "warning",
  "balloon_id": "B-001",
  "timestamp": "2025-07-18T14:32:15Z",
  "trigger_timestamp": "2025-07-18T14:32:10Z",
  "position": {
    "latitude": 47.413,
    "longitude": 0.985,
    "altitude_m": 450.0
  },
  "flight_phase": "cruising",
  "pilot_name": "Jean-Pierre Blanchard",
  "enrichment_status": "unavailable",
  "enrichment_data": {
    "pilot_name_iq": null,
    "certification_level": null,
    "contact_phone": null,
    "contact_email": null,
    "_enrichment_note": "IQ ontology was unreachable during enrichment"
  },
  "rule_specific_data": {
    "wind_speed_kmh": 28.5,
    "wind_direction_deg": 225.0,
    "sustained_duration_s": 30,
    "min_wind_in_window": 26.1,
    "max_wind_in_window": 31.2,
    "record_count_in_window": 6
  }
}
```
