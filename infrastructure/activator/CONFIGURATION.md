# SkyNav Activator Configuration Guide

## Overview

This guide helps you configure the `skynav-activator` in Microsoft Fabric to monitor balloon telemetry and trigger webhook alerts.

**Workspace**: SkyNav  
**Activator ID**: `3c599753-b6ea-42eb-b240-bcd38ec53f9e`  
**Webhook URL**: `https://skynav-agent-backend.azurewebsites.net/api/webhook`  
**Webhook Secret**: `089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7`

## Prerequisites

1. Fabric capacity must be active
2. `skynav-telemetry-stream` Eventstream must be running
3. `balloon_telemetry` table receiving data in Eventhouse

## Step 1: Open the Activator

1. Navigate to [Fabric Portal](https://app.fabric.microsoft.com)
2. Open workspace **SkyNav**
3. Click on `skynav-activator`

## Step 2: Connect Data Source

1. Click **+ Get Data** or **Connect to data**
2. Choose **Eventstream** > `skynav-telemetry-stream`
3. Alternatively, choose **Eventhouse** > `balloon_telemetry` (for query-based source)

## Step 3: Create Object (Balloon)

1. In the data preview, identify the **balloon_id** column
2. Select it as the **Object ID** to track individual balloons
3. Name the object: `Balloon`

## Step 4: Create Alert Rules

### Rule 1: Low Propane Alert

| Setting | Value |
|---------|-------|
| Name | `Low Propane Alert` |
| Attribute | `propane_level_pct` |
| Condition | `Becomes less than` |
| Threshold | `20` |
| Message | `Balloon propane level dropped below 20%. Landing recommended.` |

### Rule 2: Rapid Descent Alert

| Setting | Value |
|---------|-------|
| Name | `Rapid Descent Alert` |
| Attribute | `vertical_speed_mps` |
| Condition | `Becomes less than` |
| Threshold | `-3.0` |
| Message | `Balloon descending rapidly (>3 m/s). Check for emergency.` |

### Rule 3: Strong Wind Alert

| Setting | Value |
|---------|-------|
| Name | `Strong Wind Alert` |
| Attribute | `wind_speed_kmh` |
| Condition | `Becomes greater than` |
| Threshold | `25.0` |
| Message | `Wind speed exceeds 25 km/h. Consider altitude change or landing.` |

### Rule 4: Low Battery Alert

| Setting | Value |
|---------|-------|
| Name | `Low Battery Alert` |
| Attribute | `battery_pct` |
| Condition | `Becomes less than` |
| Threshold | `15` |
| Message | `Battery critically low (<15%). Telemetry may be lost soon.` |

## Step 5: Configure Webhook Action

For each rule, add a **Webhook** or **Custom action**:

1. Click **Add action** on the rule
2. If Webhook is available:
   - URL: `https://skynav-agent-backend.azurewebsites.net/api/webhook`
   - Method: `POST`
   - Headers: `X-Webhook-Secret: 089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7`

3. If only Teams/Email available, create a **Data Pipeline** as intermediary (see below)

## Alternative: Pipeline-based Webhook

If Activator doesn't support direct webhooks, create a Pipeline:

### Create Alert Pipeline

1. Create new **Data Pipeline**: `skynav-alert-webhook`
2. Add **Web activity**:
   - URL: `https://skynav-agent-backend.azurewebsites.net/api/webhook`
   - Method: `POST`
   - Headers:
     ```json
     {
       "Content-Type": "application/json",
       "X-Webhook-Secret": "089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7"
     }
     ```
   - Body: Use parameters passed from Activator

3. In Activator rule, select **Fabric Item** action > `skynav-alert-webhook` pipeline

## Telemetry Schema Reference

```kql
balloon_telemetry
| getschema
```

| Column | Type | Alert Field |
|--------|------|-------------|
| balloon_id | string | Object ID |
| timestamp | datetime | Event time |
| latitude | real | - |
| longitude | real | - |
| altitude_m | real | - |
| propane_level_pct | real | Low Propane (<20%) |
| vertical_speed_mps | real | Rapid Descent (<-3) |
| wind_speed_kmh | real | Strong Wind (>25) |
| battery_pct | real | Low Battery (<15%) |

## Testing

1. Start the IoT simulator:
   ```bash
   cd src/viewer
   python server.py
   ```

2. Open the 3D viewer: http://localhost:8080

3. Use the **Alert Simulator** panel (bottom-right) to trigger test alerts:
   - Select a balloon
   - Click "Low Propane", "Rapid Descent", or "Strong Wind"

4. Verify in:
   - Eventhouse: `balloon_telemetry | where propane_level_pct < 20 | take 10`
   - Activator: Check rule fired
   - Backend logs: Confirm webhook received

## Automation Script Reference

The generated rule definitions are in:
`infrastructure/activator/generate_activator_rules.py`

This script generates the full `ReflexEntities.json` structure but API deployment
currently fails with `InvalidDefinitionFormat`. Use for reference when Microsoft
fixes the API or updates documentation.
