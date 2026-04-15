"""User CRUD in MongoDB."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from bson import ObjectId


async def find_by_username(db, username: str) -> Optional[Dict[str, Any]]:
    return await db.users.find_one({"username": username})


async def create_user(db, username: str, hashed_password: str, role: str) -> Dict[str, Any]:
    doc = {
        "username": username,
        "hashed_password": hashed_password,
        "role": role,
        "created_at": datetime.now(timezone.utc),
    }
    result = await db.users.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


def user_to_out(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "username": doc["username"],
        "role": doc["role"],
        "created_at": doc["created_at"],
    }


def oid_str(oid: ObjectId) -> str:
    return str(oid)
