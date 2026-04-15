"""Alert history API."""

from typing import Annotated, List

from fastapi import APIRouter, Depends, Query

from app.database import get_database
from app.dependencies import get_current_user
from app.models.schemas import AlertOut
from app.repositories import alerts_repo

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=List[AlertOut])
async def list_alerts(
    user: Annotated[dict, Depends(get_current_user)],
    limit: int = Query(100, ge=1, le=500),
):
    db = get_database()
    rows = await alerts_repo.list_alerts(db, limit=limit)
    return [AlertOut(**alerts_repo.alert_to_out(r)) for r in rows]
