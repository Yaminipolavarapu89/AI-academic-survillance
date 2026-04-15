"""Persist surveillance alerts."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId


async def insert_alert(
    db,
    alert_type: str,
    severity: str,
    message: str,
    snapshot_base64: Optional[str],
    metadata: Dict[str, Any],
) -> Dict[str, Any]:
    doc = {
        "alert_type": alert_type,
        "severity": severity,
        "message": message,
        "snapshot_base64": snapshot_base64,
        "metadata": metadata,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.alerts.insert_one(doc)
    doc["_id"] = res.inserted_id
    return doc


async def list_alerts(db, limit: int = 100) -> List[Dict[str, Any]]:
    cursor = db.alerts.find().sort("created_at", -1).limit(limit)
    return await cursor.to_list(length=limit)


def alert_to_out(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "alert_type": doc["alert_type"],
        "severity": doc["severity"],
        "message": doc["message"],
        "snapshot_base64": doc.get("snapshot_base64"),
        "metadata": doc.get("metadata") or {},
        "created_at": doc["created_at"],
    }


async def get_by_id(db, alert_id: str) -> Optional[Dict[str, Any]]:
    try:
        oid = ObjectId(alert_id)
    except Exception:
        return None
    return await db.alerts.find_one({"_id": oid})
