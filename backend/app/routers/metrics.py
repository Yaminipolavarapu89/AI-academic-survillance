"""Model performance metrics API."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.dependencies import get_current_user
from app.models.schemas import MetricsOut
from app.services.metrics import get_metrics_tracker

router = APIRouter(prefix="/metrics", tags=["metrics"])


@router.get("", response_model=MetricsOut)
async def get_metrics(user: Annotated[dict, Depends(get_current_user)]):
    # Auth is required so only logged-in users see system analytics.
    tracker = get_metrics_tracker()
    return MetricsOut(**tracker.snapshot())

