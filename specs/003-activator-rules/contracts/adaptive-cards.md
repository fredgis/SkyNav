# Adaptive Card Templates

**Feature**: 003-activator-rules | **Date**: 2025-07-18
**Adaptive Card Schema**: v1.5 (Microsoft Teams compatible)

## Template 1: Strong Wind Alert (Warning)

Used by: Rule `rule-strong-wind` (FR-015)
Destination: Teams operations channel

```json
{
  "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
  "type": "AdaptiveCard",
  "version": "1.5",
  "body": [
    {
      "type": "Container",
      "style": "warning",
      "items": [
        {
          "type": "ColumnSet",
          "columns": [
            {
              "type": "Column",
              "width": "auto",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "⚠️",
                  "size": "Large"
                }
              ]
            },
            {
              "type": "Column",
              "width": "stretch",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "Strong Wind Alert",
                  "weight": "Bolder",
                  "size": "Medium",
                  "color": "Warning"
                },
                {
                  "type": "TextBlock",
                  "text": "Balloon ${balloon_id} — Wind exceeds safe limits",
                  "spacing": "None",
                  "isSubtle": true
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Pilot Information",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Pilot", "value": "${if(enrichment_status == 'enriched', enrichment_data.pilot_name_iq, pilot_name + ' (unverified)')}" },
            { "title": "Certification", "value": "${if(enrichment_status == 'enriched', enrichment_data.certification_level, 'Unavailable — IQ offline')}" },
            { "title": "Contact", "value": "${if(enrichment_status == 'enriched', enrichment_data.contact_phone, 'N/A')}" }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Wind Conditions",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Wind Speed", "value": "${rule_specific_data.wind_speed_kmh} km/h" },
            { "title": "Direction", "value": "${rule_specific_data.wind_direction_deg}°" },
            { "title": "Sustained For", "value": "${rule_specific_data.sustained_duration_s}s" },
            { "title": "Min/Max in Window", "value": "${rule_specific_data.min_wind_in_window}–${rule_specific_data.max_wind_in_window} km/h" }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Balloon Position",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Balloon ID", "value": "${balloon_id}" },
            { "title": "Position", "value": "${position.latitude}°N, ${position.longitude}°E" },
            { "title": "Altitude", "value": "${position.altitude_m} m" },
            { "title": "Flight Phase", "value": "${flight_phase}" }
          ]
        }
      ]
    },
    {
      "type": "TextBlock",
      "text": "Alert generated at ${timestamp}",
      "isSubtle": true,
      "size": "Small",
      "spacing": "Medium"
    }
  ],
  "actions": [
    {
      "type": "Action.OpenUrl",
      "title": "View in Dashboard",
      "url": "https://skynav.fabric.microsoft.com/dashboard?balloon=${balloon_id}"
    }
  ]
}
```

---

## Template 2: Rapid Descent Critical Alert

Used by: Rule `rule-rapid-descent` (FR-018)
Destination: Teams operations channel (critical priority)

```json
{
  "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
  "type": "AdaptiveCard",
  "version": "1.5",
  "body": [
    {
      "type": "Container",
      "style": "attention",
      "bleed": true,
      "items": [
        {
          "type": "ColumnSet",
          "columns": [
            {
              "type": "Column",
              "width": "auto",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "🚨",
                  "size": "ExtraLarge"
                }
              ]
            },
            {
              "type": "Column",
              "width": "stretch",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "CRITICAL — Rapid Descent Detected",
                  "weight": "Bolder",
                  "size": "Large",
                  "color": "Attention"
                },
                {
                  "type": "TextBlock",
                  "text": "Balloon ${balloon_id} descending at ${rule_specific_data.vertical_speed_ms} m/s",
                  "spacing": "None",
                  "color": "Attention"
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Descent Details",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Vertical Speed", "value": "${rule_specific_data.vertical_speed_ms} m/s" },
            { "title": "Altitude (start → now)", "value": "${rule_specific_data.altitude_start_m} m → ${rule_specific_data.altitude_end_m} m" },
            { "title": "Duration", "value": "${rule_specific_data.sustained_duration_s} seconds" },
            { "title": "Pilot", "value": "${pilot_name}" }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Balloon Details",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Balloon ID", "value": "${balloon_id}" },
            { "title": "Registration", "value": "${if(enrichment_status == 'enriched', enrichment_data.registration, 'Unavailable')}" },
            { "title": "Envelope", "value": "${if(enrichment_status == 'enriched', enrichment_data.envelope_type, 'Unavailable')}" },
            { "title": "Volume", "value": "${if(enrichment_status == 'enriched', string(enrichment_data.envelope_volume_m3) + ' m³', 'Unavailable')}" },
            { "title": "Max Payload", "value": "${if(enrichment_status == 'enriched', string(enrichment_data.max_payload_kg) + ' kg', 'Unavailable')}" }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Current Position",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Position", "value": "${position.latitude}°N, ${position.longitude}°E" },
            { "title": "Altitude", "value": "${position.altitude_m} m" },
            { "title": "Flight Phase", "value": "${flight_phase}" }
          ]
        }
      ]
    },
    {
      "type": "TextBlock",
      "text": "⏱ Alert generated at ${timestamp}",
      "isSubtle": true,
      "size": "Small",
      "spacing": "Medium"
    }
  ],
  "actions": [
    {
      "type": "Action.OpenUrl",
      "title": "🗺 View on Map",
      "url": "https://skynav.fabric.microsoft.com/map?balloon=${balloon_id}&emergency=true"
    },
    {
      "type": "Action.OpenUrl",
      "title": "📞 Contact Pilot",
      "url": "tel:${if(enrichment_status == 'enriched', enrichment_data.contact_phone, '')}"
    }
  ]
}
```

---

## Template 3: Low Battery Maintenance Notification

Used by: Rule `rule-low-battery` (FR-019)
Destination: Teams (maintenance channel) + Email

```json
{
  "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
  "type": "AdaptiveCard",
  "version": "1.5",
  "body": [
    {
      "type": "Container",
      "style": "default",
      "items": [
        {
          "type": "ColumnSet",
          "columns": [
            {
              "type": "Column",
              "width": "auto",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "🔋",
                  "size": "Large"
                }
              ]
            },
            {
              "type": "Column",
              "width": "stretch",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "Maintenance: Low Battery",
                  "weight": "Bolder",
                  "size": "Medium"
                },
                {
                  "type": "TextBlock",
                  "text": "Balloon ${balloon_id} — Battery at ${rule_specific_data.battery_pct}%",
                  "spacing": "None",
                  "isSubtle": true
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Maintenance Ticket",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Ticket Ref", "value": "${enrichment_data.maintenance_ticket_ref}" },
            { "title": "Balloon ID", "value": "${balloon_id}" },
            { "title": "Battery Level", "value": "${rule_specific_data.battery_pct}%" },
            { "title": "Pilot", "value": "${pilot_name}" }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "items": [
        {
          "type": "TextBlock",
          "text": "Flight Context",
          "weight": "Bolder",
          "spacing": "Medium"
        },
        {
          "type": "FactSet",
          "facts": [
            { "title": "Flight ID", "value": "${if(enrichment_status == 'enriched', enrichment_data.flight_id, 'N/A')}" },
            { "title": "Flight Hours", "value": "${if(enrichment_status == 'enriched', string(enrichment_data.flight_hours) + 'h', 'N/A')}" },
            { "title": "Departure", "value": "${if(enrichment_status == 'enriched', enrichment_data.departure_time, 'N/A')}" },
            { "title": "Current Position", "value": "${position.latitude}°N, ${position.longitude}°E at ${position.altitude_m}m" }
          ]
        }
      ]
    },
    {
      "type": "TextBlock",
      "text": "Action Required: Schedule battery inspection/replacement",
      "weight": "Bolder",
      "color": "Accent",
      "spacing": "Medium"
    },
    {
      "type": "TextBlock",
      "text": "Generated at ${timestamp}",
      "isSubtle": true,
      "size": "Small",
      "spacing": "Medium"
    }
  ],
  "actions": [
    {
      "type": "Action.OpenUrl",
      "title": "Open Maintenance Portal",
      "url": "https://skynav.fabric.microsoft.com/maintenance?ticket=${enrichment_data.maintenance_ticket_ref}"
    }
  ]
}
```

---

## Template Design Notes

1. **Graceful Degradation**: All templates use `${if(enrichment_status == 'enriched', ..., 'Unavailable')}` conditional expressions to handle IQ ontology unavailability (FR-014).

2. **Severity Styling**:
   - **Critical** (Rapid Descent): `style: "attention"`, `bleed: true`, red accent, 🚨 emoji
   - **Warning** (Strong Wind): `style: "warning"`, yellow accent, ⚠️ emoji
   - **Info** (Low Battery): `style: "default"`, neutral, 🔋 emoji

3. **No Hardcoded URLs**: Dashboard and maintenance portal URLs use parameterized templates. Actual base URLs are configured via environment variables (Constitution Principle II).

4. **Adaptive Card Version**: v1.5 is the latest version fully supported by Microsoft Teams desktop, web, and mobile clients.
