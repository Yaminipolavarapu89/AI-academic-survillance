"""Model performance monitoring (student-friendly, simulated TP/FP logic).

We track:
- total frames processed
- total detections (YOLO person boxes)
- true/false positives via a simple heuristic (no ground truth available)
- average response time (per processed frame)
"""

from __future__ import annotations

import threading
from dataclasses import dataclass
from datetime import datetime, timezone


@dataclass
class MetricsState:
    total_frames_processed: int = 0
    total_detections: int = 0
    true_positives: int = 0
    false_positives: int = 0
    average_response_time_ms: float = 0.0
    alerts_generated: int = 0
    last_updated: datetime | None = None
    _sum_response_time_ms: float = 0.0

    def as_out(self) -> dict:
        denom = self.true_positives + self.false_positives
        accuracy = (self.true_positives / denom) * 100.0 if denom > 0 else 0.0
        return {
            "total_frames_processed": self.total_frames_processed,
            "total_detections": self.total_detections,
            "true_positives": self.true_positives,
            "false_positives": self.false_positives,
            "detection_accuracy_percent": accuracy,
            "average_response_time_ms": self.average_response_time_ms,
            "alerts_generated": self.alerts_generated,
            "last_updated": self.last_updated,
        }


class MetricsTracker:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._state = MetricsState()

    def reset(self) -> None:
        with self._lock:
            self._state = MetricsState()

    def record_frame(
        self,
        *,
        detections_count: int,
        events_count: int,
        response_time_ms: float,
    ) -> None:
        """Record metrics for one processed frame.

        Simulated TP/FP heuristic:
        - If behavior events fired, treat up to `events_count` detections as TP.
        - Remaining detections are treated as FP.
        """
        detections_count = max(0, int(detections_count))
        events_count = max(0, int(events_count))
        tp_add = min(detections_count, events_count)
        fp_add = max(0, detections_count - tp_add)

        with self._lock:
            st = self._state
            st.total_frames_processed += 1
            st.total_detections += detections_count
            st.true_positives += tp_add
            st.false_positives += fp_add
            st.alerts_generated += events_count
            st._sum_response_time_ms += float(response_time_ms)
            st.average_response_time_ms = st._sum_response_time_ms / max(1, st.total_frames_processed)
            st.last_updated = datetime.now(timezone.utc)

    def snapshot(self) -> dict:
        with self._lock:
            return self._state.as_out()


_tracker = MetricsTracker()


def get_metrics_tracker() -> MetricsTracker:
    return _tracker

