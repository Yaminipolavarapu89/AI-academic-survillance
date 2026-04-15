"""
AI Powered Smart Academic Surveillance — FastAPI entrypoint.

- REST API for auth, alerts, logs, risk, heatmap, video control
- WebSocket `/ws/stream` for live frames + alerts (JWT in query string)
"""

import asyncio
import json
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import close_db, connect_db
from app.auth.security import decode_token
from app.routers import alerts, auth, events, risk, video as video_router
from app.routers import metrics as metrics_router
from app.routers import settings as settings_router
from app.services.stream_hub import StreamHub
from app.services.video_service import get_video_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    await connect_db()
    hub = StreamHub.instance()
    hub.set_loop(asyncio.get_running_loop())

    # Auto-start camera when configured (index >= 0)
    if settings.camera_index >= 0:
        get_video_service().start()

    yield

    get_video_service().stop()
    await close_db()


app = FastAPI(
    title="AI Smart Academic Surveillance",
    description="Behavioral intelligence backend with YOLOv8, MediaPipe, and MongoDB.",
    version="1.0.0",
    lifespan=lifespan,
)

_settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(events.router, prefix="/api")
app.include_router(risk.router, prefix="/api")
app.include_router(video_router.router, prefix="/api")
app.include_router(metrics_router.router, prefix="/api")
app.include_router(settings_router.router, prefix="/api")


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.websocket("/ws/stream")
async def websocket_stream(
    websocket: WebSocket,
    token: str | None = Query(default=None),
):
    """
    Real-time channel: blurred JPEG frames, alerts (with snapshot), risk, heatmap.
    Authenticate with `?token=<JWT>` because browsers cannot attach headers easily.
    """
    if not token:
        await websocket.close(code=1008)
        return
    try:
        payload = decode_token(token)
    except ValueError:
        await websocket.close(code=1008)
        return

    username = payload.get("sub")
    if not username:
        await websocket.close(code=1008)
        return

    hub = StreamHub.instance()
    await hub.connect(websocket)
    try:
        await websocket.send_text(
            json.dumps(
                {
                    "type": "hello",
                    "username": username,
                    "role": payload.get("role", "user"),
                }
            )
        )
        while True:
            # Client can send ping JSON {"type":"ping"} — optional keepalive
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
                if msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))
            except json.JSONDecodeError:
                pass
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(websocket)
