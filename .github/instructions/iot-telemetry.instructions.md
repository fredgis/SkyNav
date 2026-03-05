---
name: "iot-telemetry-instructions"
description: "Python IoT simulator conventions: Pydantic v2 models for all telemetry schemas, async azure-eventhub producers, pytest with hypothesis for property-based testing, spec-kit TDD red-green-refactor cycle"
applyTo: "**/*.py"
---

## Pydantic Telemetry Schemas

- Define all telemetry data structures as Pydantic v2 `BaseModel` subclasses — ensures JSON serialization matches Eventhouse column types
- Use `Field(description=...)` on every field for self-documenting schemas — downstream consumers rely on these descriptions
- Add `model_validator(mode="after")` for cross-field validation (e.g., altitude must be positive when status is "airborne") — catches invalid telemetry at creation time
- Use `model_config = ConfigDict(frozen=True)` for immutable telemetry records — prevents accidental mutation during batch assembly

```python
from pydantic import BaseModel, Field, model_validator, ConfigDict
from datetime import datetime

class BalloonTelemetry(BaseModel):
    model_config = ConfigDict(frozen=True)

    balloon_id: str = Field(description="Unique balloon identifier")
    timestamp: datetime = Field(description="UTC telemetry capture time")
    latitude: float = Field(ge=-90, le=90, description="GPS latitude in decimal degrees")
    longitude: float = Field(ge=-180, le=180, description="GPS longitude in decimal degrees")
    altitude_m: float = Field(ge=0, description="Altitude in meters above sea level")
    temperature_c: float = Field(description="Envelope temperature in Celsius")
    fuel_pct: float = Field(ge=0, le=100, description="Remaining fuel as percentage")

    @model_validator(mode="after")
    def validate_airborne_altitude(self) -> "BalloonTelemetry":
        if self.altitude_m > 0 and self.fuel_pct <= 0:
            raise ValueError("Airborne balloon cannot have zero fuel")
        return self
```

## Azure Event Hubs Producer

- Use async `EventHubProducerClient` with `from_connection_string()` — connection strings come from environment variables, never hardcoded
- Create batches with `create_batch(partition_key=balloon_id)` — ensures all telemetry for one balloon goes to the same partition for ordered processing
- Serialize Pydantic models with `model.model_dump_json()` and wrap in `EventData` — maintains schema fidelity through the pipeline
- Always use `async with` context manager for the producer client — guarantees connection cleanup on error

```python
from azure.eventhub.aio import EventHubProducerClient
from azure.eventhub import EventData

async def send_telemetry(client: EventHubProducerClient, records: list[BalloonTelemetry]) -> None:
    for record in records:
        batch = await client.create_batch(partition_key=record.balloon_id)
        batch.add(EventData(record.model_dump_json()))
        await client.send_batch(batch)
```

## Flight Scenario Generators

- Implement scenario generators as Python generators yielding `BalloonTelemetry` records — enables lazy evaluation for long simulations
- Parameterize GPS trajectories with waypoints and interpolation — `geopy.distance` for realistic great-circle paths
- Model altitude changes as a function of burner on/off state and ambient temperature — use simple thermal physics, not constants
- Fuel burn rate depends on altitude change rate and envelope volume — heavier burns for rapid ascents

## pytest and Hypothesis Testing

- Write `@given` strategies for every Pydantic model field using `hypothesis.strategies` — property-based testing catches edge cases manual tests miss
- Use `@pytest.fixture` for mock Event Hubs clients returning `AsyncMock` — isolates tests from Azure infrastructure
- Test serialization round-trips: `model == Model.model_validate_json(model.model_dump_json())` — ensures no data loss through Event Hubs pipeline
- Follow red-green-refactor: write the test first, see it fail, implement, see it pass, refactor

```python
from hypothesis import given, strategies as st
import pytest

@given(
    latitude=st.floats(min_value=-90, max_value=90),
    longitude=st.floats(min_value=-180, max_value=180),
    altitude_m=st.floats(min_value=0, max_value=12000),
    fuel_pct=st.floats(min_value=0.1, max_value=100),
)
def test_telemetry_serialization_roundtrip(latitude, longitude, altitude_m, fuel_pct):
    record = BalloonTelemetry(
        balloon_id="B-001",
        timestamp=datetime.utcnow(),
        latitude=latitude,
        longitude=longitude,
        altitude_m=altitude_m,
        temperature_c=25.0,
        fuel_pct=fuel_pct,
    )
    assert record == BalloonTelemetry.model_validate_json(record.model_dump_json())
```

## Configuration

- Use `pydantic-settings` `BaseSettings` with `env_prefix="SKYNAV_"` for all configuration — environment variables override defaults
- Never hardcode Event Hubs connection strings, namespace names, or API keys — use `SecretStr` for sensitive values
- Provide sensible defaults for simulator parameters (emission interval, fleet size, scenario duration) — enables quick local development
