"""Abstract publisher and console implementation for telemetry delivery."""

from __future__ import annotations

import asyncio
import json
import sys
from abc import ABC, abstractmethod
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from simulator.models import TelemetryPayload


class Publisher(ABC):
    """Abstract base class for telemetry publishers."""

    @abstractmethod
    async def publish(self, records: list[TelemetryPayload]) -> None:
        """Publish a batch of telemetry records."""

    @abstractmethod
    async def close(self) -> None:
        """Release any held resources."""


class ConsolePublisher(Publisher):
    """Prints telemetry as JSON to stdout (one record per line)."""

    async def publish(self, records: list[TelemetryPayload]) -> None:
        for record in records:
            sys.stdout.write(record.model_dump_json() + "\n")
        sys.stdout.flush()

    async def close(self) -> None:
        pass


class MultiPublisher(Publisher):
    """Fans out telemetry to multiple publishers in parallel."""

    def __init__(self, publishers: list[Publisher]) -> None:
        self._publishers = publishers

    async def publish(self, records: list[TelemetryPayload]) -> None:
        await asyncio.gather(*(p.publish(records) for p in self._publishers))

    async def close(self) -> None:
        await asyncio.gather(*(p.close() for p in self._publishers))
