#!/usr/bin/env python3
"""Send test telemetry data to Event Hub for Activator configuration."""

import asyncio
import json
import os
from datetime import datetime, timezone

from azure.eventhub.aio import EventHubProducerClient
from azure.eventhub import EventData
from azure.identity.aio import DefaultAzureCredential


async def send_test_data():
    """Send sample telemetry to Event Hub using Azure AD auth."""
    namespace = "skynav-eventhub-ns.servicebus.windows.net"
    hub_name = os.environ.get("SKYNAV_EVENTHUB_NAME", "balloon-telemetry")
    
    print(f"Connecting to Event Hub: {namespace}/{hub_name}")
    print("Using Azure AD authentication...")
    
    credential = DefaultAzureCredential()
    client = EventHubProducerClient(
        fully_qualified_namespace=namespace,
        eventhub_name=hub_name,
        credential=credential
    )
    
    # Generate test messages for 3 balloons
    balloons = ["B-001", "B-002", "B-003"]
    
    try:
        for i in range(10):
            for balloon_id in balloons:
                # Simulate different conditions per balloon
                if balloon_id == "B-001":
                    propane = 85.0 - i * 7  # Will drop below 20%
                    vertical_speed = 0.5 if i < 7 else -4.0  # Rapid descent at end
                elif balloon_id == "B-002":
                    propane = 90.0 - i * 2
                    vertical_speed = 0.3
                else:
                    propane = 95.0 - i * 1
                    vertical_speed = -0.2
                
                wind_speed = 15.0 + i * 2 if balloon_id == "B-003" else 12.0
                
                payload = {
                    "balloon_id": balloon_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "latitude": 47.2 + i * 0.001,
                    "longitude": 0.7 + i * 0.001,
                    "altitude_m": 400 + i * 10,
                    "heading_deg": 45.0,
                    "ground_speed_kmh": 12.5,
                    "vertical_speed_mps": vertical_speed,
                    "wind_speed_kmh": wind_speed,
                    "wind_direction_deg": 180.0,
                    "temperature_c": 18.0,
                    "pressure_hpa": 1013.25,
                    "propane_level_pct": propane,
                    "battery_pct": 95.0 - i * 2,
                    "flight_phase": "cruising",
                    "pilot_name": "Test Pilot"
                }
                
                batch = await client.create_batch(partition_key=balloon_id)
                batch.add(EventData(json.dumps(payload)))
                await client.send_batch(batch)
                
                print(f"  {balloon_id}: alt={payload['altitude_m']}m, propane={propane:.0f}%, wind={wind_speed:.0f}km/h, vspeed={vertical_speed:.1f}m/s")
            
            await asyncio.sleep(0.5)  # Small delay between batches
        
        print("\n✅ 30 telemetry messages sent successfully!")
        print("\nYou can now configure the Activator in Fabric portal.")
        
    finally:
        await client.close()
        await credential.close()


if __name__ == "__main__":
    asyncio.run(send_test_data())
