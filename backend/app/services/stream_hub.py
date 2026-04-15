"""
Broadcast JSON messages to all connected WebSocket clients (alerts, frames, risk).
Thread-safe scheduling from the video worker via asyncio.run_coroutine_threadsafe.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List, Set

from fastapi import WebSocket
from starlette.websockets import WebSocketState


class StreamHub:
    _instance: StreamHub | None = None

    def __init__(self) -> None:
        self._clients: Set[WebSocket] = set()
        self._loop: asyncio.AbstractEventLoop | None = None

    @classmethod
    def instance(cls) -> StreamHub:
        if cls._instance is None:
            cls._instance = StreamHub()
        return cls._instance

    def set_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def get_loop(self) -> asyncio.AbstractEventLoop | None:
        return self._loop

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self._clients.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self._clients.discard(ws)

    async def broadcast_json(self, payload: Dict[str, Any]) -> None:
        dead: List[WebSocket] = []
        text = json.dumps(payload, default=str)
        for ws in list(self._clients):
            try:
                if ws.client_state != WebSocketState.CONNECTED:
                    dead.append(ws)
                    continue
                await ws.send_text(text)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    def schedule_broadcast(self, payload: Dict[str, Any]) -> None:
        """Call from non-async video thread."""
        if self._loop is None:
            return
        asyncio.run_coroutine_threadsafe(self.broadcast_json(payload), self._loop)


# --- Helpers for message shapes expected by the React dashboard ---

def frame_message(image_b64: str) -> Dict[str, Any]:
    return {"type": "frame", "image_base64": image_b64, "format": "jpeg"}


def alert_message(
    alert_type: str,
    severity: str,
    message: str,
    snapshot_base64: str | None,
    metadata: Dict[str, Any],
    created_at_iso: str,
) -> Dict[str, Any]:
    return {
        "type": "alert",
        "alert_type": alert_type,
        "severity": severity,
        "message": message,
        "snapshot_base64": snapshot_base64,
        "metadata": metadata,
        "created_at": created_at_iso,
    }


def risk_message(score: float, breakdown: Dict[str, float]) -> Dict[str, Any]:
    return {"type": "risk", "current_score": score, "breakdown": breakdown}


def heatmap_message(rows: int, cols: int, cells: list) -> Dict[str, Any]:
    return {"type": "heatmap", "grid_rows": rows, "grid_cols": cols, "cells": cells}
