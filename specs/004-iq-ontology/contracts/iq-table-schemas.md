# Data Contract: IQ Table Schemas

**Feature**: 004-iq-ontology  
**Date**: 2026-03-17  
**Consumers**: Enrichment queries (spec 003 activator rules), Fabric IQ ontology (CopilotKit agent), MCP server tools, React dashboard

## Overview

This contract defines the KQL table schemas for the 6 IQ ontology reference tables in the SkyNav Eventhouse. All tables are created with `.create-merge` for idempotency. Downstream consumers (enrichment queries, Fabric IQ YAML, MCP tools) depend on exact column names and types per Constitution Principle III (Data Contract Alignment).

## Table Schemas

### iq_balloons

```kql
.create-merge table iq_balloons (
    balloon_id: string,
    balloon_name: string,
    model: string,
    manufacturer: string,
    envelope_volume_m3: real,
    max_altitude_m: real,
    registration: string,
    status: string,
    home_site_id: string
)
```

**Foreign keys**: `home_site_id` → `iq_sites.site_id`  
**Status values**: `active`, `maintenance`, `retired`

### iq_pilots

```kql
.create-merge table iq_pilots (
    pilot_id: string,
    first_name: string,
    last_name: string,
    license_number: string,
    license_expiry: datetime,
    rating: string,
    phone: string,
    email: string,
    status: string
)
```

**Uniqueness**: `license_number` must be unique across rows  
**Rating values**: `student`, `private`, `commercial`  
**Status values**: `active`, `inactive`, `suspended`

### iq_pilot_balloon_certification

```kql
.create-merge table iq_pilot_balloon_certification (
    pilot_id: string,
    balloon_id: string,
    certified_date: datetime,
    expiry_date: datetime,
    certification_type: string
)
```

**Foreign keys**: `pilot_id` → `iq_pilots.pilot_id`, `balloon_id` → `iq_balloons.balloon_id`  
**Certification type values**: `initial`, `renewal`, `type_rating`

### iq_sites

```kql
.create-merge table iq_sites (
    site_id: string,
    site_name: string,
    latitude: real,
    longitude: real,
    elevation_m: real,
    site_type: string,
    runway_heading_deg: real,
    max_wind_knots: real,
    status: string
)
```

**Coordinate bounds**: latitude ∈ [47.0, 47.8], longitude ∈ [0.0, 2.0] (Loire Valley)  
**Site type values**: `launch`, `landing`, `both`  
**Status values**: `active`, `closed`, `seasonal`

### iq_restricted_zones

```kql
.create-merge table iq_restricted_zones (
    zone_id: string,
    zone_name: string,
    zone_type: string,
    center_latitude: real,
    center_longitude: real,
    radius_km: real,
    floor_ft: int,
    ceiling_ft: int,
    authority: string,
    active_from: datetime,
    active_to: datetime
)
```

**Zone type values**: `CTR`, `TMA`, `P`, `R`, `D`  
**Note**: `active_to` is nullable (null = permanently active zone)

### iq_flights

```kql
.create-merge table iq_flights (
    flight_id: string,
    balloon_id: string,
    pilot_id: string,
    launch_site_id: string,
    landing_site_id: string,
    planned_departure: datetime,
    actual_departure: datetime,
    actual_arrival: datetime,
    passengers: int,
    flight_status: string,
    notes: string
)
```

**Foreign keys**: `balloon_id` → `iq_balloons`, `pilot_id` → `iq_pilots`, `launch_site_id` → `iq_sites`, `landing_site_id` → `iq_sites`  
**Nullable columns**: `landing_site_id`, `actual_arrival`, `notes`  
**Flight status values**: `scheduled`, `airborne`, `completed`, `cancelled`, `diverted`

## Enrichment Query Contracts

Each enrichment query joins `balloon_telemetry` (streaming) with IQ reference tables (static).

### enrich-balloon

**Input**: `balloon_telemetry` rows  
**Join**: `balloon_telemetry.balloon_id` → `iq_balloons.balloon_id`  
**Output columns**: all `balloon_telemetry` columns + `balloon_name`, `model`, `manufacturer`, `status` (as `balloon_status`)

### enrich-pilot

**Input**: `balloon_telemetry` rows  
**Join path**: `balloon_telemetry.balloon_id` → `iq_flights.balloon_id` (where `flight_status == "airborne"`) → `iq_pilots.pilot_id`  
**Output columns**: all `balloon_telemetry` columns + `first_name`, `last_name`, `license_number`, `rating`

### enrich-zones

**Input**: `balloon_telemetry` rows (latest per balloon)  
**Join**: Spatial cross-apply with `iq_restricted_zones` using `geo_distance_2points(latitude, longitude, center_latitude, center_longitude) < radius_km * 1000`  
**Output columns**: `balloon_id`, `timestamp`, `latitude`, `longitude`, `altitude_m`, `zone_id`, `zone_name`, `zone_type`, `distance_m`, `floor_ft`, `ceiling_ft`

### enrich-sites

**Input**: `balloon_telemetry` rows (latest per balloon)  
**Join**: Spatial cross-apply with `iq_sites`, ordered by distance, top 3  
**Output columns**: `balloon_id`, `timestamp`, `latitude`, `longitude`, `nearest_site_1_name`, `nearest_site_1_distance_km`, `nearest_site_2_name`, `nearest_site_2_distance_km`, `nearest_site_3_name`, `nearest_site_3_distance_km`

### enrich-flight

**Input**: `balloon_telemetry` rows  
**Join path**: `balloon_telemetry.balloon_id` → `iq_flights` (active) → `iq_balloons`, `iq_pilots`, `iq_sites` (launch + landing)  
**Output columns**: all `balloon_telemetry` columns + `flight_id`, `balloon_name`, `pilot_first_name`, `pilot_last_name`, `launch_site_name`, `landing_site_name`, `flight_status`, `passengers`

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SKYNAV_FABRIC_WORKSPACE_ID` | Yes | Fabric workspace GUID |
| `SKYNAV_FABRIC_DATABASE_ID` | Yes | Eventhouse KQL database GUID |
| `SKYNAV_FABRIC_TENANT_ID` | CI/CD only | Azure AD tenant for service principal auth |
| `SKYNAV_FABRIC_CLIENT_ID` | CI/CD only | Service principal client ID |
| `SKYNAV_FABRIC_CLIENT_SECRET` | CI/CD only | Service principal client secret |
