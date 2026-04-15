"""Risk score summary and heatmap (high-traffic zones)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.database import get_database
from app.dependencies import get_current_user
from app.models.schemas import HeatmapOut, RiskSummaryOut
from app.repositories import heatmap_repo, risk_repo

router = APIRouter(prefix="/risk", tags=["risk"])


@router.get("/summary", response_model=RiskSummaryOut)
async def risk_summary(user: Annotated[dict, Depends(get_current_user)]):
    db = get_database()
    st = await risk_repo.get_risk_state(db)
    hist = await risk_repo.risk_history_recent(db, limit=30)
    return RiskSummaryOut(
        current_score=float(st.get("current_score", 0)),
        score_breakdown={k: float(v) for k, v in (st.get("breakdown") or {}).items()},
        last_updated=st.get("last_updated"),
        recent_history=hist,
    )


@router.get("/heatmap", response_model=HeatmapOut)
async def heatmap(user: Annotated[dict, Depends(get_current_user)]):
    db = get_database()
    g = await heatmap_repo.get_grid(db)
    norm = heatmap_repo.normalize_cells(g["cells"])
    return HeatmapOut(grid_rows=g["rows"], grid_cols=g["cols"], cells=norm)
