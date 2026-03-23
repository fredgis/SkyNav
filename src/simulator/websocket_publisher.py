"""WebSocket publisher — broadcasts telemetry to connected browser clients."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import TYPE_CHECKING

from aiohttp import web

from simulator.publisher import Publisher

if TYPE_CHECKING:
    from simulator.models import TelemetryPayload

logger = logging.getLogger(__name__)


class WebSocketPublisher(Publisher):
    """Broadcasts telemetry JSON to all connected WebSocket clients."""

    def __init__(self) -> None:
        self._clients: set[web.WebSocketResponse] = set()

    def register(self, ws: web.WebSocketResponse) -> None:
        self._clients.add(ws)
        logger.info("WebSocket client connected (%d total)", len(self._clients))

    def unregister(self, ws: web.WebSocketResponse) -> None:
        self._clients.discard(ws)
        logger.info("WebSocket client disconnected (%d remaining)", len(self._clients))

    async def publish(self, records: list[TelemetryPayload]) -> None:
        if not self._clients:
            return
        payload = json.dumps([
            json.loads(r.model_dump_json()) for r in records
        ])
        dead: list[web.WebSocketResponse] = []
        for ws in self._clients:
            try:
                await ws.send_str(payload)
            except (ConnectionResetError, ConnectionError):
                dead.append(ws)
        for ws in dead:
            self.unregister(ws)

    async def close(self) -> None:
        for ws in list(self._clients):
            await ws.close()
        self._clients.clear()
