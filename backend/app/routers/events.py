"""Event log table API."""

from typing import Annotated, List

from fastapi import APIRouter, Depends, Query

from app.database import get_database
from app.dependencies import get_current_user
from app.models.schemas import EventLogOut
from app.repositories import events_repo

router = APIRouter(prefix="/events", tags=["events"])


@router.get("", response_model=List[EventLogOut])
async def list_events(
    user: Annotated[dict, Depends(get_current_user)],
    limit: int = Query(200, ge=1, le=1000),
):
    db = get_database()
    rows = await events_repo.list_events(db, limit=limit)
    return [EventLogOut(**events_repo.event_to_out(r)) for r in rows]
