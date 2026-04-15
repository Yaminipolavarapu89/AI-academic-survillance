"""General event log lines for the dashboard table."""

from datetime import datetime, timezone
from typing import Any, Dict, List

from motor.motor_asyncio import AsyncIOMotorDatabase


async def log_event(
    db: AsyncIOMotorDatabase,
    event_type: str,
    message: str,
    details: Dict[str, Any] | None = None,
) -> None:
    doc = {
        "event_type": event_type,
        "message": message,
        "details": details or {},
        "created_at": datetime.now(timezone.utc),
    }
    await db.event_logs.insert_one(doc)


async def list_events(db: AsyncIOMotorDatabase, limit: int = 200) -> List[Dict[str, Any]]:
    cursor = db.event_logs.find().sort("created_at", -1).limit(limit)
    return await cursor.to_list(length=limit)


def event_to_out(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "event_type": doc["event_type"],
        "message": doc["message"],
        "details": doc.get("details") or {},
        "created_at": doc["created_at"],
    }
