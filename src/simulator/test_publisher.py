"""Tests for publishers — console and Event Hub."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from io import StringIO

import pytest

from simulator.models import TelemetryPayload
from simulator.publisher import ConsolePublisher


def _make_payload(**overrides: object) -> TelemetryPayload:
    defaults = dict(
        balloon_id="B-001",
        timestamp=datetime(2026, 3, 5, 8, 30, 0, tzinfo=timezone.utc),
        latitude=47.3,
        longitude=1.0,
        altitude_m=300.0,
        heading_deg=180.0,
        speed_kmh=10.0,
        wind_speed_kmh=12.0,
        wind_direction_deg=200.0,
        temperature_c=15.0,
        propane_level_pct=80.0,
        passenger_count=4,
        flight_phase="cruising",
        pilot_name="Jean-Pierre Blanchard",
    )
    defaults.update(overrides)
    return TelemetryPayload(**defaults)


class TestConsolePublisher:
    @pytest.mark.asyncio
    async def test_writes_valid_json(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """ConsolePublisher writes valid JSON to stdout."""
        buf = StringIO()
        monkeypatch.setattr("sys.stdout", buf)

        publisher = ConsolePublisher()
        payload = _make_payload()
        await publisher.publish([payload])

        output = buf.getvalue().strip()
        parsed = json.loads(output)
        assert parsed["balloon_id"] == "B-001"

    @pytest.mark.asyncio
    async def test_output_contains_all_14_fields(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """Output contains all 14 required telemetry fields."""
        buf = StringIO()
        monkeypatch.setattr("sys.stdout", buf)

        publisher = ConsolePublisher()
        await publisher.publish([_make_payload()])

        parsed = json.loads(buf.getvalue().strip())
        required_fields = {
            "balloon_id", "timestamp", "latitude", "longitude",
            "altitude_m", "heading_deg", "speed_kmh",
            "wind_speed_kmh", "wind_direction_deg", "temperature_c",
            "propane_level_pct", "passenger_count", "flight_phase",
            "pilot_name",
        }
        assert required_fields.issubset(parsed.keys())

    @pytest.mark.asyncio
    async def test_multiple_records_one_per_line(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """Each record gets its own line."""
        buf = StringIO()
        monkeypatch.setattr("sys.stdout", buf)

        publisher = ConsolePublisher()
        await publisher.publish([_make_payload(balloon_id="B-001"), _make_payload(balloon_id="B-002")])

        lines = [l for l in buf.getvalue().strip().split("\n") if l]
        assert len(lines) == 2
        assert json.loads(lines[0])["balloon_id"] == "B-001"
        assert json.loads(lines[1])["balloon_id"] == "B-002"


class TestEventHubPublisher:
    """US4: EventHubPublisher with mocked Azure client."""

    @pytest.mark.asyncio
    async def test_sends_with_partition_key(self) -> None:
        """Batches use balloon_id as partition key."""
        from unittest.mock import AsyncMock, MagicMock, patch

        mock_batch = MagicMock()
        mock_batch.add = MagicMock()

        mock_client = AsyncMock()
        mock_client.create_batch = AsyncMock(return_value=mock_batch)
        mock_client.send_batch = AsyncMock()
        mock_client.close = AsyncMock()

        from simulator.eventhub_publisher import EventHubPublisher

        publisher = EventHubPublisher.__new__(EventHubPublisher)
        publisher._client = mock_client
        publisher._retry_delay = 1.0
        publisher._max_retry_delay = 30.0

        payload = _make_payload()
        await publisher.publish([payload])

        mock_client.create_batch.assert_called_once_with(partition_key="B-001")
        mock_client.send_batch.assert_called_once_with(mock_batch)

    @pytest.mark.asyncio
    async def test_error_handling_continues(self) -> None:
        """EventHubError is caught, logged, and doesn't crash."""
        from unittest.mock import AsyncMock, patch

        mock_client = AsyncMock()
        mock_client.create_batch = AsyncMock(
            side_effect=ConnectionError("Network unreachable")
        )
        mock_client.close = AsyncMock()

        from simulator.eventhub_publisher import EventHubPublisher

        publisher = EventHubPublisher.__new__(EventHubPublisher)
        publisher._client = mock_client
        publisher._retry_delay = 0.01  # Fast for testing
        publisher._max_retry_delay = 0.1

        # Should not raise
        await publisher.publish([_make_payload()])

    @pytest.mark.asyncio
    async def test_exponential_backoff(self) -> None:
        """Retry delay doubles on consecutive failures up to max."""
        from unittest.mock import AsyncMock

        mock_client = AsyncMock()
        mock_client.create_batch = AsyncMock(
            side_effect=ConnectionError("fail")
        )
        mock_client.close = AsyncMock()

        from simulator.eventhub_publisher import EventHubPublisher

        publisher = EventHubPublisher.__new__(EventHubPublisher)
        publisher._client = mock_client
        publisher._retry_delay = 0.01
        publisher._max_retry_delay = 0.1

        await publisher.publish([_make_payload()])
        assert publisher._retry_delay == pytest.approx(0.02)

        await publisher.publish([_make_payload()])
        assert publisher._retry_delay == pytest.approx(0.04)

        # After many failures, caps at max
        for _ in range(10):
            await publisher.publish([_make_payload()])
        assert publisher._retry_delay <= publisher._max_retry_delay

    @pytest.mark.asyncio
    async def test_graceful_close(self) -> None:
        """Close calls client.close()."""
        from unittest.mock import AsyncMock

        mock_client = AsyncMock()
        mock_client.close = AsyncMock()

        from simulator.eventhub_publisher import EventHubPublisher

        publisher = EventHubPublisher.__new__(EventHubPublisher)
        publisher._client = mock_client

        await publisher.close()
        mock_client.close.assert_called_once()
