"""Start/stop local camera processing (admin only for mutations)."""

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.dependencies import get_current_user, require_admin
from app.services.video_service import get_video_service

router = APIRouter(prefix="/video", tags=["video"])

class VideoSourceRequest(BaseModel):
    path: str


class RtspSourceRequest(BaseModel):
    url: str


@router.get("/status")
async def video_status(user: Annotated[dict, Depends(get_current_user)]):
    svc = get_video_service()
    return {**svc.status(), "user": user["username"]}


@router.post("/start", dependencies=[Depends(require_admin)])
async def video_start():
    svc = get_video_service()
    ok = svc.start("camera", "")
    return {"started": ok, **svc.status()}


@router.post("/start-file", dependencies=[Depends(require_admin)])
async def video_start_file(body: VideoSourceRequest):
    svc = get_video_service()
    ok = svc.start("video_file", body.path)
    return {"started": ok, **svc.status()}


@router.post("/start-rtsp", dependencies=[Depends(require_admin)])
async def video_start_rtsp(body: RtspSourceRequest):
    svc = get_video_service()
    ok = svc.start("rtsp", body.url)
    return {"started": ok, **svc.status()}


@router.post("/stop", dependencies=[Depends(require_admin)])
async def video_stop():
    svc = get_video_service()
    svc.stop()
    return {"running": svc.is_running()}
