"""Send sample telemetry data to Azure Event Hub for Eventstream mapping validation.

Uses SAS connection string from SKYNAV_EVENTHUB_CONNECTION_STRING env var.
Requires: pip install azure-eventhub
"""

import asyncio
import json
import os
from datetime import datetime, timezone

RECORDS = [
    {
        "balloon_id": "B-001",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "latitude": 47.413,
        "longitude": 0.985,
        "altitude_m": 450.0,
        "heading_deg": 135.0,
        "speed_kmh": 12.5,
        "wind_speed_kmh": 8.3,
        "wind_direction_deg": 220.0,
        "temperature_c": 15.2,
        "propane_level_pct": 78.5,
        "passenger_count": 4,
        "flight_phase": "cruising",
        "pilot_name": "Jean-Pierre Blanchard",
    },
    {
        "balloon_id": "B-002",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "latitude": 47.325,
        "longitude": 1.070,
        "altitude_m": 280.0,
        "heading_deg": 90.0,
        "speed_kmh": 15.0,
        "wind_speed_kmh": 11.2,
        "wind_direction_deg": 180.0,
        "temperature_c": 14.8,
        "propane_level_pct": 65.0,
        "passenger_count": 6,
        "flight_phase": "ascending",
        "pilot_name": "Sophie Duval",
    },
    {
        "balloon_id": "B-003",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "latitude": 47.479,
        "longitude": 1.182,
        "altitude_m": 0.0,
        "heading_deg": 0.0,
        "speed_kmh": 0.0,
        "wind_speed_kmh": 5.0,
        "wind_direction_deg": 310.0,
        "temperature_c": 13.5,
        "propane_level_pct": 95.0,
        "passenger_count": 3,
        "flight_phase": "preflight",
        "pilot_name": "Antoine Lefevre",
    },
]


async def main() -> None:
    from azure.eventhub import EventData
    from azure.eventhub.aio import EventHubProducerClient

    conn_str = os.environ.get("SKYNAV_EVENTHUB_CONNECTION_STRING")
    if not conn_str:
        print("ERROR: Set SKYNAV_EVENTHUB_CONNECTION_STRING environment variable")
        return

    # Extract EntityPath from connection string if present
    hub = None
    for part in conn_str.split(";"):
        if part.startswith("EntityPath="):
            hub = part.split("=", 1)[1]
            break
    hub = hub or os.environ.get("SKYNAV_EVENTHUB_NAME", "balloon-telemetry")

    client = EventHubProducerClient.from_connection_string(
        conn_str=conn_str,
        eventhub_name=hub,
    )
    async with client:
        for r in RECORDS:
            batch = await client.create_batch(partition_key=r["balloon_id"])
            batch.add(EventData(json.dumps(r)))
            await client.send_batch(batch)
            print(f"Sent: {r['balloon_id']} - {r['flight_phase']} at alt {r['altitude_m']}m")

    print(f"\nDone! {len(RECORDS)} messages sent to {hub}")


if __name__ == "__main__":
    asyncio.run(main())
