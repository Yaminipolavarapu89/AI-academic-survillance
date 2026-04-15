"""Pydantic models for API requests and responses."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=6, max_length=128)
    role: Literal["admin", "user"] = "user"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    username: str
    role: str
    created_at: datetime


class AlertOut(BaseModel):
    id: str
    alert_type: str
    severity: str
    message: str
    snapshot_base64: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class EventLogOut(BaseModel):
    id: str
    event_type: str
    message: str
    details: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class RiskSummaryOut(BaseModel):
    current_score: float
    score_breakdown: Dict[str, float]
    last_updated: Optional[datetime]
    recent_history: List[Dict[str, Any]]


class HeatmapOut(BaseModel):
    grid_rows: int
    grid_cols: int
    cells: List[List[float]]  # normalized 0–1 counts for visualization


class PrivacySettingsOut(BaseModel):
    enabled: bool
    mode: str = "pixelate"


class PrivacySettingsUpdate(BaseModel):
    enabled: bool


class MetricsOut(BaseModel):
    total_frames_processed: int
    total_detections: int
    true_positives: int
    false_positives: int
    detection_accuracy_percent: float
    average_response_time_ms: float
    alerts_generated: int
    last_updated: Optional[datetime]
