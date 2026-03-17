# Data Model: IQ Ontology & Reference Data Infrastructure

**Feature**: 004-iq-ontology  
**Date**: 2026-03-17

## Entities

### iq_balloons

The fleet balloon registry. Each row represents a registered hot air balloon in the SkyNav fleet. Primary lookup table for telemetry enrichment and CopilotKit agent queries.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `balloon_id` | `string` | Primary identifier, non-empty | Unique fleet identifier (e.g., "B-001"), aligns with `balloon_telemetry.balloon_id` |
| `balloon_name` | `string` | Non-empty | Display name (e.g., "Le Roi Soleil") |
| `model` | `string` | Non-empty | Balloon model designation (e.g., "Cameron A-210") |
| `manufacturer` | `string` | Non-empty | Manufacturer name (e.g., "Cameron Balloons") |
| `envelope_volume_m3` | `real` | > 0 | Envelope volume in cubic meters |
| `max_altitude_m` | `real` | > 0 | Maximum certified altitude in meters |
| `registration` | `string` | Non-empty | Aviation registration number (e.g., "F-HBAL") |
| `status` | `string` | enum: active, maintenance, retired | Current operational status |
| `home_site_id` | `string` | References `iq_sites.site_id` | Home base site identifier |

---

### iq_pilots

Licensed balloon pilots in the SkyNav operation. Queried for flight assignment eligibility and CopilotKit "who is flying?" questions.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `pilot_id` | `string` | Primary identifier, non-empty | Unique pilot identifier (e.g., "P-001") |
| `first_name` | `string` | Non-empty | Pilot first name |
| `last_name` | `string` | Non-empty | Pilot family name |
| `license_number` | `string` | Unique, non-empty | French BPL license number (e.g., "FRA-BPL-2019-0042") |
| `license_expiry` | `datetime` | ISO 8601 | License expiration date |
| `rating` | `string` | enum: student, private, commercial | Pilot rating level |
| `phone` | `string` | Non-empty | Contact phone number |
| `email` | `string` | Non-empty | Contact email address |
| `status` | `string` | enum: active, inactive, suspended | Current availability status |

---

### iq_pilot_balloon_certification

Many-to-many junction table linking pilots to the balloons they are certified to fly. Governs flight assignment eligibility.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `pilot_id` | `string` | References `iq_pilots.pilot_id` | Certified pilot |
| `balloon_id` | `string` | References `iq_balloons.balloon_id` | Certified balloon |
| `certified_date` | `datetime` | ISO 8601 | Date certification was granted |
| `expiry_date` | `datetime` | ISO 8601 | Date certification expires |
| `certification_type` | `string` | enum: initial, renewal, type_rating | Type of certification |

**Composite key**: `(pilot_id, balloon_id)` — each pilot-balloon pair should appear at most once with current certification.

---

### iq_sites

Geographic locations used for balloon operations. Includes launch sites, landing sites, and dual-purpose sites. All coordinates within the Loire Valley region.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `site_id` | `string` | Primary identifier, non-empty | Unique site identifier (e.g., "S-001") |
| `site_name` | `string` | Non-empty | Location name (e.g., "Amboise — Château") |
| `latitude` | `real` | 47.0 ≤ v ≤ 47.8 | GPS latitude in decimal degrees |
| `longitude` | `real` | 0.0 ≤ v ≤ 2.0 | GPS longitude in decimal degrees |
| `elevation_m` | `real` | ≥ 0 | Ground elevation in meters above sea level |
| `site_type` | `string` | enum: launch, landing, both | Operational type |
| `runway_heading_deg` | `real` | 0 ≤ v < 360 | Primary runway/launch heading in degrees |
| `max_wind_knots` | `real` | > 0 | Maximum safe wind speed for operations in knots |
| `status` | `string` | enum: active, closed, seasonal | Current operational status |

---

### iq_restricted_zones

Airspace restrictions that balloons must avoid or gain clearance for. Modeled as circles with center point and radius for geo-distance proximity checks.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `zone_id` | `string` | Primary identifier, non-empty | Unique zone identifier (e.g., "Z-001") |
| `zone_name` | `string` | Non-empty | Zone name (e.g., "Tours CTR") |
| `zone_type` | `string` | enum: CTR, TMA, P, R, D | Airspace classification |
| `center_latitude` | `real` | Valid latitude | Zone center GPS latitude |
| `center_longitude` | `real` | Valid longitude | Zone center GPS longitude |
| `radius_km` | `real` | > 0 | Zone radius in kilometers |
| `floor_ft` | `int` | ≥ 0 | Lower altitude boundary in feet |
| `ceiling_ft` | `int` | > floor_ft | Upper altitude boundary in feet |
| `authority` | `string` | Non-empty | Governing authority (e.g., "DGAC") |
| `active_from` | `datetime` | ISO 8601 | Zone activation start date |
| `active_to` | `datetime` | ISO 8601, nullable | Zone deactivation date (null = permanent) |

---

### iq_flights

Flight records linking balloons, pilots, and sites. Central entity for operational queries and enrichment. `landing_site_id` and `actual_arrival` are nullable for in-progress flights.

| Column | KQL Type | Constraints | Description |
|--------|----------|-------------|-------------|
| `flight_id` | `string` | Primary identifier, non-empty | Unique flight identifier (e.g., "FL-001") |
| `balloon_id` | `string` | References `iq_balloons.balloon_id` | Assigned balloon |
| `pilot_id` | `string` | References `iq_pilots.pilot_id` | Assigned pilot |
| `launch_site_id` | `string` | References `iq_sites.site_id` | Departure site |
| `landing_site_id` | `string` | Nullable, references `iq_sites.site_id` | Arrival site (null if airborne) |
| `planned_departure` | `datetime` | ISO 8601 | Scheduled departure time |
| `actual_departure` | `datetime` | ISO 8601 | Actual departure time |
| `actual_arrival` | `datetime` | ISO 8601, nullable | Actual arrival time (null if airborne) |
| `passengers` | `int` | ≥ 0 | Passenger count |
| `flight_status` | `string` | enum: scheduled, airborne, completed, cancelled, diverted | Current flight status |
| `notes` | `string` | Nullable | Free-text notes about the flight |

---

## Relationships

```text
iq_sites
├── 1──N iq_balloons (home_site_id → site_id)
├── 1──N iq_flights (launch_site_id → site_id)
└── 1──N iq_flights (landing_site_id → site_id)

iq_balloons
├── N──M iq_pilots (via iq_pilot_balloon_certification)
└── 1──N iq_flights (balloon_id)

iq_pilots
├── N──M iq_balloons (via iq_pilot_balloon_certification)
└── 1──N iq_flights (pilot_id)

iq_restricted_zones
└── (spatial join to balloon_telemetry via geo_distance_2points)

balloon_telemetry (existing, spec 001)
├── N──1 iq_balloons (balloon_id)
└── (spatial proximity to iq_sites and iq_restricted_zones)
```

## Referential Integrity Rules

These are not enforced by KQL at the database level but are verified by validation queries:

1. Every `iq_balloons.home_site_id` MUST exist in `iq_sites.site_id`
2. Every `iq_pilot_balloon_certification.pilot_id` MUST exist in `iq_pilots.pilot_id`
3. Every `iq_pilot_balloon_certification.balloon_id` MUST exist in `iq_balloons.balloon_id`
4. Every `iq_flights.balloon_id` MUST exist in `iq_balloons.balloon_id`
5. Every `iq_flights.pilot_id` MUST exist in `iq_pilots.pilot_id`
6. Every `iq_flights.launch_site_id` MUST exist in `iq_sites.site_id`
7. Every non-null `iq_flights.landing_site_id` MUST exist in `iq_sites.site_id`
8. Every `iq_flights` pilot-balloon pair SHOULD have a valid certification in `iq_pilot_balloon_certification`
9. `iq_pilots.license_number` values MUST be unique across all rows

## Seed Data Summary

| Table | Row Count | Key Data Points |
|-------|-----------|----------------|
| `iq_sites` | 7 | Loire Valley châteaux locations (Amboise, Chenonceau, Chaumont, Blois, Chinon, Villandry, Langeais) |
| `iq_balloons` | 5 | French-named balloons from real manufacturers (Cameron, Kubicek, Ultramagic, Lindstrand) |
| `iq_pilots` | 5 | French pilots with BPL license numbers |
| `iq_restricted_zones` | 3 | Tours CTR, Tours TMA, Chinon Military Danger zone |
| `iq_pilot_balloon_certification` | 8 | Each pilot certified for 1–3 balloons |
| `iq_flights` | 6 | Mix of completed, airborne, and scheduled flights |
