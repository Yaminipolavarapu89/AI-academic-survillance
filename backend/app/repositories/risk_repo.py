"""Risk score state and time series."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from motor.motor_asyncio import AsyncIOMotorDatabase

STATE_ID = "global_risk_state"


async def get_risk_state(db: AsyncIOMotorDatabase) -> Dict[str, Any]:
    doc = await db.risk_state.find_one({"_id": STATE_ID})
    if not doc:
        default = {
            "_id": STATE_ID,
            "current_score": 0.0,
            "breakdown": {"fighting": 0.0, "loitering": 0.0, "running": 0.0, "other": 0.0},
            "last_updated": datetime.now(timezone.utc),
        }
        await db.risk_state.insert_one(default)
        return default
    return doc


async def update_risk_on_alert(
    db: AsyncIOMotorDatabase,
    alert_type: str,
    increment: float = 8.0,
    decay_per_minute: float = 2.0,
) -> Dict[str, Any]:
    """
    Bump score for alert category and apply simple time-based decay vs last update.
    Student-friendly heuristic: score is capped at 100.
    """
    now = datetime.now(timezone.utc)
    state = await get_risk_state(db)
    last = state.get("last_updated") or now
    if hasattr(last, "tzinfo") and last.tzinfo is None:
        last = last.replace(tzinfo=timezone.utc)

    minutes = max(0.0, (now - last).total_seconds() / 60.0)
    decay = decay_per_minute * minutes

    breakdown = dict(state.get("breakdown") or {})
    for k in list(breakdown.keys()):
        breakdown[k] = max(0.0, float(breakdown[k]) - decay)

    key = alert_type if alert_type in breakdown else "other"
    breakdown[key] = breakdown.get(key, 0.0) + increment

    current = min(100.0, sum(breakdown.values()))
    # Renormalize if over 100
    if current > 100.0:
        factor = 100.0 / current
        breakdown = {k: v * factor for k, v in breakdown.items()}
        current = 100.0

    await db.risk_state.update_one(
        {"_id": STATE_ID},
        {
            "$set": {
                "current_score": current,
                "breakdown": breakdown,
                "last_updated": now,
            }
        },
        upsert=True,
    )

    hist = {
        "created_at": now,
        "score": current,
        "breakdown": breakdown.copy(),
        "trigger": alert_type,
    }
    await db.risk_history.insert_one(hist)

    return {"current_score": current, "breakdown": breakdown, "last_updated": now}


async def risk_history_recent(db: AsyncIOMotorDatabase, limit: int = 30) -> List[Dict[str, Any]]:
    cursor = db.risk_history.find().sort("created_at", -1).limit(limit)
    rows = await cursor.to_list(length=limit)
    out = []
    for r in rows:
        out.append(
            {
                "created_at": r["created_at"],
                "score": r["score"],
                "breakdown": r.get("breakdown"),
                "trigger": r.get("trigger"),
            }
        )
    return list(reversed(out))
