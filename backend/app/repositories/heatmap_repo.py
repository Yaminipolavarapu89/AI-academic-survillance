"""Grid-based zone occupancy for a simple heatmap."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

from motor.motor_asyncio import AsyncIOMotorDatabase

HEATMAP_ID = "global_heatmap"
DEFAULT_ROWS, DEFAULT_COLS = 6, 8


async def get_grid(db: AsyncIOMotorDatabase) -> Dict[str, Any]:
    doc = await db.heatmap.find_one({"_id": HEATMAP_ID})
    if not doc:
        cells = [[0.0 for _ in range(DEFAULT_COLS)] for _ in range(DEFAULT_ROWS)]
        default = {
            "_id": HEATMAP_ID,
            "rows": DEFAULT_ROWS,
            "cols": DEFAULT_COLS,
            "cells": cells,
            "updated_at": datetime.now(timezone.utc),
        }
        await db.heatmap.insert_one(default)
        return default
    return doc


async def increment_many(
    db: AsyncIOMotorDatabase,
    positions: List[Tuple[int, int]],
    amount: float = 0.5,
) -> None:
    """Batch-update heatmap cells (one DB round-trip per flush)."""
    if not positions:
        return
    doc = await get_grid(db)
    rows, cols = doc["rows"], doc["cols"]
    cells: List[List[float]] = doc["cells"]
    for (row, col) in positions:
        r = max(0, min(rows - 1, row))
        c = max(0, min(cols - 1, col))
        cells[r][c] = float(cells[r][c]) + amount
    await db.heatmap.update_one(
        {"_id": HEATMAP_ID},
        {"$set": {"cells": cells, "updated_at": datetime.now(timezone.utc)}},
    )


async def increment_cell(
    db: AsyncIOMotorDatabase,
    row: int,
    col: int,
    amount: float = 1.0,
) -> None:
    doc = await get_grid(db)
    rows, cols = doc["rows"], doc["cols"]
    r = max(0, min(rows - 1, row))
    c = max(0, min(cols - 1, col))
    cells: List[List[float]] = doc["cells"]
    cells[r][c] = float(cells[r][c]) + amount
    await db.heatmap.update_one(
        {"_id": HEATMAP_ID},
        {"$set": {"cells": cells, "updated_at": datetime.now(timezone.utc)}},
    )


def normalize_cells(cells: List[List[float]]) -> List[List[float]]:
    flat = [x for row in cells for x in row]
    m = max(flat) if flat else 1.0
    if m <= 0:
        m = 1.0
    return [[float(x) / m for x in row] for row in cells]
