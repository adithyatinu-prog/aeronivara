"""WebSocket connection manager for real-time telemetry and alert broadcasting."""

from typing import Set
from fastapi import WebSocket


class WebSocketManager:
    """Manages active WebSocket clients with safe broadcast and cleanup."""

    def __init__(self) -> None:
        self._connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    @property
    def client_count(self) -> int:
        return len(self._connections)

    async def broadcast_json(self, payload: dict) -> None:
        if not self._connections:
            return
        dead: list[WebSocket] = []
        for ws in list(self._connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections.discard(ws)
