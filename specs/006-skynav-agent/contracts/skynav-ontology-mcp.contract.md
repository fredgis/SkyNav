# SkyNav Ontology MCP Server Contract

**MCP Server**: `skynav-ontology`  
**Version**: 1.0.0  
**Purpose**: Query Microsoft Fabric IQ ontology for fleet entities and relationships

---

## Configuration

The server requires two environment variables:

| Variable | Description | Example |
|----------|-------------|---------|
| `SKYNAV_ONTOLOGY_API_URL` | Fabric IQ API endpoint | `https://api.fabric.microsoft.com/v1/iq/ontology` |
| `SKYNAV_ONTOLOGY_NAME` | Ontology name | `skynav` |

Missing configuration throws a startup error.

---

## Entity Type Reference

The SkyNav ontology defines **6 entity types**:

| Entity Type | Key Properties | Description |
|-------------|----------------|-------------|
| **Balloon** | `balloon_id`, `registration`, `envelope_volume_m3`, `max_payload_kg` | Hot air balloon aircraft |
| **Pilot** | `pilot_id`, `name`, `license_number`, `certifications[]` | Licensed balloon pilot |
| **Flight** | `flight_id`, `balloon_id`, `pilot_id`, `departure_time`, `landing_time`, `duration_hours` | Individual flight record |
| **Site** | `site_id`, `name`, `latitude`, `longitude`, `surface_type`, `approved` | Landing/launch site |
| **RestrictedZone** | `zone_id`, `name`, `zone_type`, `min_altitude_m`, `max_altitude_m`, `geometry` | No-fly zone (GeoJSON polygon) |
| **WeatherWindow** | `window_id`, `start_time`, `end_time`, `flyability_score`, `wind_summary` | Safe flying time slot |

---

## Tool 1: `get_entities`

**Description**: List all entities of a specific type (or all entities if no filter).

### Input Schema (Zod)

```typescript
z.object({
  entity_type: z.enum([
    "Balloon", 
    "Pilot", 
    "Flight", 
    "Site", 
    "RestrictedZone", 
    "WeatherWindow"
  ]).optional().describe("Optional entity type filter")
})
```

### Output Example

```json
{
  "entities": [
    {
      "entity_type": "Balloon",
      "id": "B-001",
      "properties": {
        "balloon_id": "B-001",
        "registration": "F-HBAL",
        "envelope_volume_m3": 3200,
        "max_payload_kg": 600,
        "color_scheme": "Red and Gold",
        "manufacturer": "Cameron Balloons",
        "year_built": 2019
      },
      "relationships": {
        "certified_pilots": ["P-101", "P-102"],
        "recent_flights": ["FL-2024-001", "FL-2024-002"]
      }
    },
    {
      "entity_type": "Balloon",
      "id": "B-002",
      "properties": {
        "balloon_id": "B-002",
        "registration": "F-HSKY",
        "envelope_volume_m3": 2800,
        "max_payload_kg": 500,
        "color_scheme": "Blue and White",
        "manufacturer": "Lindstrand",
        "year_built": 2021
      },
      "relationships": {
        "certified_pilots": ["P-101", "P-103"],
        "recent_flights": ["FL-2024-003"]
      }
    }
  ]
}
```

---

## Tool 2: `get_entity_detail`

**Description**: Get full details for a specific entity by type and ID.

### Input Schema (Zod)

```typescript
z.object({
  entity_type: z.string().describe("Entity type (e.g., Balloon, Pilot)"),
  entity_id: z.string().describe("Unique entity identifier")
})
```

### Output Example

```json
{
  "entity": {
    "entity_type": "Pilot",
    "id": "P-101",
    "properties": {
      "pilot_id": "P-101",
      "name": "Marie Dubois",
      "license_number": "FR-BAL-12345",
      "certifications": ["Commercial Balloon Pilot", "Hot Air Balloon Instructor"],
      "total_flight_hours": 1247,
      "languages": ["French", "English"]
    },
    "relationships": {
      "certified_balloons": ["B-001", "B-002", "B-003"],
      "recent_flights": ["FL-2024-001", "FL-2024-003", "FL-2024-005"],
      "preferred_sites": ["S-001", "S-003"]
    }
  }
}
```

---

## Tool 3: `get_relationships`

**Description**: Query relationships between entity types (e.g., "which Pilots can fly which Balloons").

### Input Schema (Zod)

```typescript
z.object({
  source_type: z.string().optional().describe("Optional source entity type filter"),
  target_type: z.string().optional().describe("Optional target entity type filter")
})
```

### Output Example

```json
{
  "relationships": [
    {
      "source_type": "Balloon",
      "target_type": "Pilot",
      "relation_type": "many_to_many",
      "relation_name": "certified_pilots",
      "instances": [
        {
          "source_id": "B-001",
          "target_id": "P-101"
        },
        {
          "source_id": "B-001",
          "target_id": "P-102"
        },
        {
          "source_id": "B-002",
          "target_id": "P-101"
        },
        {
          "source_id": "B-002",
          "target_id": "P-103"
        }
      ]
    },
    {
      "source_type": "Flight",
      "target_type": "Balloon",
      "relation_type": "one_to_many",
      "relation_name": "balloon",
      "instances": [
        {
          "source_id": "FL-2024-001",
          "target_id": "B-001"
        },
        {
          "source_id": "FL-2024-002",
          "target_id": "B-001"
        },
        {
          "source_id": "FL-2024-003",
          "target_id": "B-002"
        }
      ]
    }
  ]
}
```

---

## Tool 4: `search_ontology`

**Description**: Full-text search across all entity properties (supports natural language queries).

### Input Schema (Zod)

```typescript
z.object({
  query: z.string().describe("Search query text"),
  entity_type: z.string().optional().describe("Optional entity type filter")
})
```

### Output Example

```json
{
  "results": [
    {
      "entity_type": "Pilot",
      "id": "P-101",
      "relevance_score": 0.92,
      "matched_fields": ["name", "certifications"],
      "properties": {
        "pilot_id": "P-101",
        "name": "Marie Dubois",
        "license_number": "FR-BAL-12345",
        "certifications": ["Commercial Balloon Pilot", "Hot Air Balloon Instructor"],
        "total_flight_hours": 1247
      }
    },
    {
      "entity_type": "Balloon",
      "id": "B-003",
      "relevance_score": 0.78,
      "matched_fields": ["properties.color_scheme"],
      "properties": {
        "balloon_id": "B-003",
        "registration": "F-HMBR",
        "color_scheme": "Multicolor Rainbow",
        "envelope_volume_m3": 3000
      }
    }
  ]
}
```

---

## Tool 5: `check_restricted_zones`

**Description**: Check if a flight route intersects any restricted zones at a given altitude.

### Input Schema (Zod)

```typescript
z.object({
  route_geojson: z.object({
    type: z.literal("LineString").describe("GeoJSON type must be LineString"),
    coordinates: z.array(z.array(z.number())).describe("Array of [longitude, latitude] pairs")
  }),
  altitude_m: z.number().min(0).describe("Flight altitude in meters")
})
```

### Algorithm

1. Query all `RestrictedZone` entities from the ontology
2. For each zone, check:
   - Does the altitude fall within `[min_altitude_m, max_altitude_m]`?
   - Does any route coordinate fall inside the zone's polygon geometry?
3. Return status `"CLEAR"` or `"VIOLATION"` with a list of violated zones

### Output Example (Clear)

```json
{
  "status": "CLEAR",
  "violations": []
}
```

### Output Example (Violation)

```json
{
  "status": "VIOLATION",
  "violations": [
    {
      "zone_id": "RZ-001",
      "name": "Loire Valley Wildlife Reserve",
      "zone_type": "nature_protection",
      "min_altitude_m": 0,
      "max_altitude_m": 1000,
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [0.95, 47.38],
            [1.05, 47.38],
            [1.05, 47.45],
            [0.95, 47.45],
            [0.95, 47.38]
          ]
        ]
      }
    },
    {
      "zone_id": "RZ-003",
      "name": "Military Airspace Sector B",
      "zone_type": "military",
      "min_altitude_m": 500,
      "max_altitude_m": 3000,
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [0.85, 47.30],
            [1.15, 47.30],
            [1.15, 47.50],
            [0.85, 47.50],
            [0.85, 47.30]
          ]
        ]
      }
    }
  ]
}
```

---

## Data Flow

```
Copilot SDK → MCP Protocol → skynav-ontology-mcp → FabricIqClient → Fabric IQ API
                                                                           │
                                                                           └─ GET /v1/iq/ontology/{name}/entities
                                                                              GET /v1/iq/ontology/{name}/entities/{type}/{id}
                                                                              GET /v1/iq/ontology/{name}/relationships
                                                                              GET /v1/iq/ontology/{name}/search
```

All API calls use Bearer token authentication (provided by Fabric workspace context).

---

## Error Handling

All tools throw errors with structured messages:

```typescript
{
  "error": "Entity not found",
  "message": "No entity of type 'Balloon' with ID 'B-999'",
  "timestamp": "2024-06-15T08:42:17Z"
}
```

Copilot SDK receives these as MCP error responses and surfaces them to the user.
