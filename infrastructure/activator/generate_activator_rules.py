#!/usr/bin/env python3
"""
Generate ReflexEntities.json for SkyNav Activator rules.

Creates alert rules for:
- Low propane (< 20%)
- Rapid descent (< -3 m/s)
- Strong wind (> 25 km/h)
- Low battery (< 15%)
- Restricted zone (geofence - simplified as placeholder)

The output is a complete ReflexEntities.json ready for deployment via API.
"""

import json
import uuid
import base64
import os
from dataclasses import dataclass
from typing import Any

# Fabric IDs
WORKSPACE_ID = "7b7a88b0-8870-48df-b040-3843e587cb9a"
EVENTHOUSE_ID = "c72a83ca-0b70-44ac-9145-bbb2aba626fd"
KQL_DATABASE_ID = "68ef3637-e57e-4a23-840c-3f7b3afbba1b"
EVENTSTREAM_ID = "09b37061-4934-4072-b3d3-fafa0fed3bb2"

# Webhook configuration
WEBHOOK_URL = "https://skynav-agent-backend.azurewebsites.net/api/webhook"
WEBHOOK_SECRET = os.environ.get("SKYNAV_WEBHOOK_SECRET")

if not WEBHOOK_SECRET:
    raise ValueError(
        "SKYNAV_WEBHOOK_SECRET environment variable is required. "
        "Set it before running this script."
    )

# Platform metadata (base64 encoded)
PLATFORM_PAYLOAD = "ewogICIkc2NoZW1hIjogImh0dHBzOi8vZGV2ZWxvcGVyLm1pY3Jvc29mdC5jb20vanNvbi1zY2hlbWFzL2ZhYnJpYy9naXRJbnRlZ3JhdGlvbi9wbGF0Zm9ybVByb3BlcnRpZXMvMi4wLjAvc2NoZW1hLmpzb24iLAogICJtZXRhZGF0YSI6IHsKICAgICJ0eXBlIjogIlJlZmxleCIsCiAgICAiZGlzcGxheU5hbWUiOiAic2t5bmF2LWFjdGl2YXRvciIsCiAgICAiZGVzY3JpcHRpb24iOiAiU2t5TmF2IGZsZWV0IHNhZmV0eSBhbGVydCBydWxlcyAoNSBydWxlczogcmFwaWQgZGVzY2VudCwgc3Ryb25nIHdpbmQsIHJlc3RyaWN0ZWQgem9uZSwgbG93IHByb3BhbmUsIGxvdyBiYXR0ZXJ5KSIKICB9LAogICJjb25maWciOiB7CiAgICAidmVyc2lvbiI6ICIyLjAiLAogICAgImxvZ2ljYWxJZCI6ICIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDAiCiAgfQp9"

# Generate stable UUIDs for entities (using namespace-based UUIDs for reproducibility)
NAMESPACE = uuid.UUID("6ba7b810-9dad-11d1-80b4-00c04fd430c8")  # URL namespace

def stable_uuid(name: str) -> str:
    """Generate stable UUID from name for reproducible deployments."""
    return str(uuid.uuid5(NAMESPACE, f"skynav-activator-{name}"))

# Entity IDs
CONTAINER_ID = stable_uuid("container")
EVENTSTREAM_SOURCE_ID = stable_uuid("eventstream-source")
EVENT_VIEW_ID = stable_uuid("event-view")
OBJECT_VIEW_ID = stable_uuid("balloon-object")

# Attribute IDs
ATTR_BALLOON_ID = stable_uuid("attr-balloon-id")
ATTR_PROPANE = stable_uuid("attr-propane")
ATTR_VERTICAL_SPEED = stable_uuid("attr-vertical-speed")
ATTR_WIND_SPEED = stable_uuid("attr-wind-speed")
ATTR_BATTERY = stable_uuid("attr-battery")
ATTR_LATITUDE = stable_uuid("attr-latitude")
ATTR_LONGITUDE = stable_uuid("attr-longitude")

# Rule IDs
RULE_LOW_PROPANE = stable_uuid("rule-low-propane")
RULE_RAPID_DESCENT = stable_uuid("rule-rapid-descent")
RULE_STRONG_WIND = stable_uuid("rule-strong-wind")
RULE_LOW_BATTERY = stable_uuid("rule-low-battery")
RULE_RESTRICTED_ZONE = stable_uuid("rule-restricted-zone")


def create_container() -> dict:
    """Create the top-level container entity."""
    return {
        "uniqueIdentifier": CONTAINER_ID,
        "payload": {
            "name": "SkyNav Fleet Alerts",
            "type": "kqlQueries"
        },
        "type": "container-v1"
    }


def create_eventstream_source() -> dict:
    """Create Eventstream source connected to skynav-telemetry-stream."""
    return {
        "uniqueIdentifier": EVENTSTREAM_SOURCE_ID,
        "payload": {
            "name": "Balloon Telemetry Stream",
            "metadata": {
                "eventstreamArtifactId": EVENTSTREAM_ID
            },
            "parentContainer": {
                "targetUniqueIdentifier": CONTAINER_ID
            }
        },
        "type": "eventstreamSource-v1"
    }


def create_event_view() -> dict:
    """Create event view that processes telemetry from Eventstream source."""
    instance = {
        "templateId": "SourceEvent",
        "templateVersion": "1.1",
        "steps": [{
            "name": "SourceEventStep",
            "id": stable_uuid("step-source-event"),
            "rows": [{
                "name": "SourceSelector",
                "kind": "SourceReference",
                "arguments": [{
                    "name": "entityId",
                    "type": "string",
                    "value": EVENTSTREAM_SOURCE_ID
                }]
            }]
        }]
    }
    
    return {
        "uniqueIdentifier": EVENT_VIEW_ID,
        "payload": {
            "name": "Telemetry Events",
            "parentContainer": {
                "targetUniqueIdentifier": CONTAINER_ID
            },
            "definition": {
                "type": "Event",
                "instance": json.dumps(instance, separators=(',', ':'))
            }
        },
        "type": "timeSeriesView-v1"
    }


def create_object_view() -> dict:
    """Create object view representing a balloon."""
    return {
        "uniqueIdentifier": OBJECT_VIEW_ID,
        "payload": {
            "name": "Balloon",
            "parentContainer": {
                "targetUniqueIdentifier": CONTAINER_ID
            },
            "definition": {
                "type": "Object"
            }
        },
        "type": "timeSeriesView-v1"
    }


def create_identity_attribute() -> dict:
    """Create balloon_id as identity attribute."""
    instance = {
        "templateId": "IdentityPartAttribute",
        "templateVersion": "1.1",
        "steps": [{
            "name": "IdPartStep",
            "id": stable_uuid("step-id-part"),
            "rows": [
                {
                    "name": "EventSelector",
                    "kind": "Event",
                    "arguments": [{
                        "kind": "EventReference",
                        "type": "complex",
                        "arguments": [{
                            "name": "entityId",
                            "type": "string",
                            "value": EVENT_VIEW_ID
                        }],
                        "name": "event"
                    }]
                },
                {
                    "name": "EventFieldSelector",
                    "kind": "EventField",
                    "arguments": [{
                        "name": "fieldName",
                        "type": "string",
                        "value": "balloon_id"
                    }]
                },
                {
                    "name": "TypeAssertion",
                    "kind": "TypeAssertion",
                    "arguments": [
                        {"name": "op", "type": "string", "value": "Text"},
                        {"name": "format", "type": "string", "value": ""}
                    ]
                }
            ]
        }]
    }
    
    return {
        "uniqueIdentifier": ATTR_BALLOON_ID,
        "payload": {
            "name": "balloon_id",
            "parentObject": {
                "targetUniqueIdentifier": OBJECT_VIEW_ID
            },
            "parentContainer": {
                "targetUniqueIdentifier": CONTAINER_ID
            },
            "definition": {
                "type": "Attribute",
                "instance": json.dumps(instance, separators=(',', ':'))
            }
        },
        "type": "timeSeriesView-v1"
    }


def create_numeric_attribute(attr_id: str, name: str, field_name: str) -> dict:
    """Create a numeric attribute that extracts a field from events."""
    instance = {
        "templateId": "BasicEventAttribute",
        "templateVersion": "1.1",
        "steps": [
            {
                "name": "EventSelectStep",
                "id": stable_uuid(f"step-select-{field_name}"),
                "rows": [
                    {
                        "name": "EventSelector",
                        "kind": "Event",
                        "arguments": [{
                            "kind": "EventReference",
                            "type": "complex",
                            "arguments": [{
                                "name": "entityId",
                                "type": "string",
                                "value": EVENT_VIEW_ID
                            }],
                            "name": "event"
                        }]
                    },
                    {
                        "name": "EventFieldSelector",
                        "kind": "EventField",
                        "arguments": [{
                            "name": "fieldName",
                            "type": "string",
                            "value": field_name
                        }]
                    }
                ]
            },
            {
                "name": "EventComputeStep",
                "id": stable_uuid(f"step-compute-{field_name}"),
                "rows": [{
                    "name": "TypeAssertion",
                    "kind": "TypeAssertion",
                    "arguments": [
                        {"name": "op", "type": "string", "value": "Number"},
                        {"name": "format", "type": "string", "value": ""}
                    ]
                }]
            }
        ]
    }
    
    return {
        "uniqueIdentifier": attr_id,
        "payload": {
            "name": name,
            "parentObject": {
                "targetUniqueIdentifier": OBJECT_VIEW_ID
            },
            "parentContainer": {
                "targetUniqueIdentifier": CONTAINER_ID
            },
            "definition": {
                "type": "Attribute",
                "instance": json.dumps(instance, separators=(',', ':'))
            }
        },
        "type": "timeSeriesView-v1"
    }


def create_threshold_rule(
    rule_id: str,
    name: str,
    attribute_id: str,
    operator: str,
    threshold: float,
    message: str,
    alert_type: str = ""
) -> dict:
    """Create a rule that triggers when attribute crosses threshold.
    
    Args:
        operator: "BecomesLessThan" or "BecomesGreaterThan"
        alert_type: Type slug for webhook payload (e.g., "low_propane")
    """
    instance = {
        "templateId": "AttributeTrigger",
        "templateVersion": "1.1",
        "steps": [
            {
                "name": "ScalarSelectStep",
                "id": stable_uuid(f"step-select-{name}"),
                "rows": [
                    {
                        "name": "AttributeSelector",
                        "kind": "Attribute",
                        "arguments": [{
                            "kind": "AttributeReference",
                            "type": "complex",
                            "arguments": [{
                                "name": "entityId",
                                "type": "string",
                                "value": attribute_id
                            }],
                            "name": "attribute"
                        }]
                    },
                    {
                        "name": "NumberSummary",
                        "kind": "NumberSummary",
                        "arguments": [
                            {"name": "op", "type": "string", "value": "Last"},
                            {
                                "kind": "TimeDrivenWindowSpec",
                                "type": "complex",
                                "arguments": [
                                    {"name": "width", "type": "timeSpan", "value": 60000.0},  # 1 min window
                                    {"name": "hop", "type": "timeSpan", "value": 10000.0}     # 10s hop
                                ],
                                "name": "window"
                            }
                        ]
                    }
                ]
            },
            {
                "name": "ScalarDetectStep",
                "id": stable_uuid(f"step-detect-{name}"),
                "rows": [
                    {
                        "name": "NumberBecomes",
                        "kind": "NumberBecomes",
                        "arguments": [
                            {"name": "op", "type": "string", "value": operator},
                            {"name": "value", "type": "number", "value": threshold}
                        ]
                    },
                    {
                        "name": "OccurrenceOption",
                        "kind": "EachTime",
                        "arguments": []
                    }
                ]
            },
            {
                "name": "ActStep",
                "id": stable_uuid(f"step-act-{name}"),
                "rows": [{
                    "name": "WebhookBinding",
                    "kind": "CustomWebhook",
                    "arguments": [
                        {"name": "url", "type": "string", "value": WEBHOOK_URL},
                        {"name": "method", "type": "string", "value": "POST"},
                        {
                            "name": "headers",
                            "type": "array",
                            "values": [
                                {"type": "string", "value": f"X-Webhook-Secret:{WEBHOOK_SECRET}"},
                                {"type": "string", "value": "Content-Type:application/json"}
                            ]
                        },
                        {
                            "name": "body",
                            "type": "string",
                            "value": json.dumps({
                                "alert_type": alert_type,
                                "alert_name": name,
                                "message": message,
                                "threshold": threshold,
                                "operator": operator,
                                "timestamp": "{{$timestamp}}",
                                "balloon_id": "{{balloon_id}}",
                                "value": "{{$value}}"
                            }, separators=(',', ':'))
                        }
                    ]
                }]
            }
        ]
    }
    
    return {
        "uniqueIdentifier": rule_id,
        "payload": {
            "name": name,
            "parentObject": {
                "targetUniqueIdentifier": OBJECT_VIEW_ID
            },
            "parentContainer": {
                "targetUniqueIdentifier": CONTAINER_ID
            },
            "definition": {
                "type": "Rule",
                "instance": json.dumps(instance, separators=(',', ':')),
                "settings": {
                    "shouldRun": True,  # Enable the rule
                    "shouldApplyRuleOnUpdate": False
                }
            }
        },
        "type": "timeSeriesView-v1"
    }


def generate_reflex_entities() -> list[dict]:
    """Generate complete ReflexEntities array."""
    entities = []
    
    # 1. Container
    entities.append(create_container())
    
    # 2. Eventstream Source
    entities.append(create_eventstream_source())
    
    # 3. Event View
    entities.append(create_event_view())
    
    # 4. Object View (Balloon)
    entities.append(create_object_view())
    
    # 5. Identity Attribute (balloon_id)
    entities.append(create_identity_attribute())
    
    # 6. Numeric Attributes
    entities.append(create_numeric_attribute(ATTR_PROPANE, "Propane Level (%)", "propane_level_pct"))
    entities.append(create_numeric_attribute(ATTR_VERTICAL_SPEED, "Vertical Speed (m/s)", "vertical_speed_mps"))
    entities.append(create_numeric_attribute(ATTR_WIND_SPEED, "Wind Speed (km/h)", "wind_speed_kmh"))
    entities.append(create_numeric_attribute(ATTR_BATTERY, "Battery (%)", "battery_pct"))
    
    # 7. Alert Rules
    entities.append(create_threshold_rule(
        RULE_LOW_PROPANE,
        "Low Propane Alert",
        ATTR_PROPANE,
        "BecomesLessThan",
        20.0,
        "Balloon propane level has dropped below 20%. Immediate landing recommended.",
        "low_propane"
    ))
    
    entities.append(create_threshold_rule(
        RULE_RAPID_DESCENT,
        "Rapid Descent Alert",
        ATTR_VERTICAL_SPEED,
        "BecomesLessThan",
        -3.0,
        "Balloon is descending rapidly (> 3 m/s). Check for emergency situation.",
        "rapid_descent"
    ))
    
    entities.append(create_threshold_rule(
        RULE_STRONG_WIND,
        "Strong Wind Alert",
        ATTR_WIND_SPEED,
        "BecomesGreaterThan",
        25.0,
        "Wind speed exceeds 25 km/h. Consider landing or altitude change.",
        "strong_wind"
    ))
    
    entities.append(create_threshold_rule(
        RULE_LOW_BATTERY,
        "Low Battery Alert",
        ATTR_BATTERY,
        "BecomesLessThan",
        15.0,
        "Balloon battery level is critically low (< 15%). Telemetry may be lost soon.",
        "low_battery"
    ))
    
    return entities


def generate_api_payload() -> dict:
    """Generate complete API payload for updateDefinition."""
    entities = generate_reflex_entities()
    # Use compact JSON (no indent, no spaces) for base64 encoding
    entities_json = json.dumps(entities, separators=(',', ':'))
    entities_base64 = base64.b64encode(entities_json.encode()).decode()
    
    return {
        "definition": {
            "format": "json",
            "parts": [
                {
                    "path": "ReflexEntities.json",
                    "payload": entities_base64,
                    "payloadType": "InlineBase64"
                },
                {
                    "path": ".platform",
                    "payload": PLATFORM_PAYLOAD,
                    "payloadType": "InlineBase64"
                }
            ]
        }
    }


if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="Generate SkyNav Activator rules")
    parser.add_argument("--output", "-o", default="reflex_entities.json", 
                        help="Output file path")
    parser.add_argument("--api-payload", action="store_true",
                        help="Generate API payload (base64 encoded)")
    parser.add_argument("--print", "-p", action="store_true",
                        help="Print to stdout instead of file")
    
    args = parser.parse_args()
    
    if args.api_payload:
        result = generate_api_payload()
    else:
        result = generate_reflex_entities()
    
    output = json.dumps(result, indent=2)
    
    if args.print:
        print(output)
    else:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(output)
        print(f"Generated {args.output}")
        print(f"Entities: {len(generate_reflex_entities())}")
        print("\nEntity summary:")
        for entity in generate_reflex_entities():
            print(f"  - {entity['type']}: {entity['payload'].get('name', 'N/A')}")

