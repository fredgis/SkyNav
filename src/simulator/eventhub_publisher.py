"""EventHubPublisher — sends telemetry to Azure Event Hubs with error handling."""

from __future__ import annotations

import asyncio
import logging
from typing import TYPE_CHECKING

from simulator.publisher import Publisher

if TYPE_CHECKING:
    from simulator.models import TelemetryPayload

logger = logging.getLogger(__name__)


class EventHubPublisher(Publisher):
    """Publishes telemetry to Azure Event Hubs using async batched sending."""

    def __init__(
        self,
        connection_string: str | None = None,
        eventhub_name: str = "",
        fully_qualified_namespace: str | None = None,
    ) -> None:
        from azure.eventhub.aio import EventHubProducerClient

        if fully_qualified_namespace:
            from azure.identity.aio import DefaultAzureCredential

            self._credential = DefaultAzureCredential()
            self._client = EventHubProducerClient(
                fully_qualified_namespace=fully_qualified_namespace,
                eventhub_name=eventhub_name,
                credential=self._credential,
            )
        elif connection_string:
            self._credential = None
            self._client = EventHubProducerClient.from_connection_string(
                conn_str=connection_string,
                eventhub_name=eventhub_name,
            )
        else:
            raise ValueError("Provide either connection_string or fully_qualified_namespace")
        self._retry_delay = 1.0
        self._max_retry_delay = 30.0

    async def publish(self, records: list[TelemetryPayload]) -> None:
        from azure.eventhub import EventData
        from azure.eventhub.exceptions import EventHubError

        try:
            for record in records:
                batch = await self._client.create_batch(partition_key=record.balloon_id)
                batch.add(EventData(record.model_dump_json()))
                await self._client.send_batch(batch)

            # Reset backoff on success
            self._retry_delay = 1.0

        except (EventHubError, ConnectionError, OSError) as exc:
            logger.error(
                "Event Hub send failed (retry in %.0fs): %s",
                self._retry_delay,
                exc,
            )
            await asyncio.sleep(self._retry_delay)
            self._retry_delay = min(self._retry_delay * 2, self._max_retry_delay)

    async def close(self) -> None:
        try:
            await self._client.close()
            if self._credential:
                await self._credential.close()
            logger.info("Event Hub connection closed")
        except Exception as exc:
            logger.error("Error closing Event Hub connection: %s", exc)
