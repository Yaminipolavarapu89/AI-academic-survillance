"""System settings (privacy mode toggle)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.dependencies import get_current_user, require_admin
from app.models.schemas import PrivacySettingsOut, PrivacySettingsUpdate
from app.services.video_service import get_video_service

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("/privacy", response_model=PrivacySettingsOut)
async def get_privacy(user: Annotated[dict, Depends(get_current_user)]):
    svc = get_video_service()
    enabled = svc.privacy_enabled()
    mode = svc.privacy_mode()
    return PrivacySettingsOut(enabled=enabled, mode=mode)


@router.post("/privacy", response_model=PrivacySettingsOut, dependencies=[Depends(require_admin)])
async def set_privacy(body: PrivacySettingsUpdate):
    svc = get_video_service()
    if body.enabled is None:
        raise HTTPException(status_code=400, detail="Missing enabled field")
    svc.set_privacy_enabled(bool(body.enabled))
    return PrivacySettingsOut(enabled=svc.privacy_enabled(), mode=svc.privacy_mode())

