"""
Hybrid behavioral intelligence: rule-based layer on top of detections + pose hints.

- Fighting: two people close + elevated combined speed (proxy for chaotic motion).
- Loitering: same grid cell occupied > threshold seconds.
- Running / panic: single-person speed above threshold.
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import numpy as np

from app.services.tracker import TrackedPerson


@dataclass
class BehaviorConfig:
    # Tuned for a classroom demo so alerts can appear within ~3–5 seconds.
    fight_pair_dist_px: float = 150.0
    fight_speed_sum: float = 140.0  # px/s heuristic
    loiter_seconds: float = 6.0
    run_speed_px_s: float = 170.0
    grid_rows: int = 6
    grid_cols: int = 8


@dataclass
class BehaviorEvent:
    kind: str  # fighting | loitering | running
    severity: str
    message: str
    metadata: dict = field(default_factory=dict)


class BehaviorEngine:
    def __init__(self, frame_width: int, frame_height: int, cfg: Optional[BehaviorConfig] = None):
        self.w = frame_width
        self.h = frame_height
        self.cfg = cfg or BehaviorConfig()
        # track_id -> list of (timestamp, cx, cy)
        self._hist: Dict[int, List[Tuple[float, float, float]]] = {}
        # track_id -> (grid_r, grid_c, t_enter)
        self._loiter: Dict[int, Tuple[int, int, float]] = {}
        self._last_alert_at: Dict[str, float] = {}

    def _cell(self, cx: float, cy: float) -> Tuple[int, int]:
        c = int(self.cfg.grid_cols * cx / max(1, self.w))
        r = int(self.cfg.grid_rows * cy / max(1, self.h))
        c = max(0, min(self.cfg.grid_cols - 1, c))
        r = max(0, min(self.cfg.grid_rows - 1, r))
        return r, c

    def _speed(self, tid: int, t: float, cx: float, cy: float) -> float:
        h = self._hist.setdefault(tid, [])
        h.append((t, cx, cy))
        # keep last 8 samples
        if len(h) > 8:
            del h[:-8]
        if len(h) < 2:
            return 0.0
        t0, x0, y0 = h[-2]
        t1, x1, y1 = h[-1]
        dt = max(1e-3, t1 - t0)
        return float(np.hypot(x1 - x0, y1 - y0) / dt)

    def _cooldown_ok(self, key: str, t: float, seconds: float = 4.0) -> bool:
        last = self._last_alert_at.get(key, 0.0)
        if t - last < seconds:
            return False
        self._last_alert_at[key] = t
        return True

    def analyze(
        self,
        tracks: List[TrackedPerson],
        t_mono: float,
        pose_arms_spread: bool = False,
    ) -> List[BehaviorEvent]:
        """
        pose_arms_spread: optional heuristic from MediaPipe (wide shoulders / wrists apart).
        """
        events: List[BehaviorEvent] = []

        # Per-track speed + loitering
        speeds: Dict[int, float] = {}
        for tr in tracks:
            speeds[tr.track_id] = self._speed(tr.track_id, t_mono, tr.cx, tr.cy)
            r, c = self._cell(tr.cx, tr.cy)
            key = (tr.track_id, r, c)
            prev = self._loiter.get(tr.track_id)
            if prev is None or prev[0] != r or prev[1] != c:
                self._loiter[tr.track_id] = (r, c, t_mono)
            else:
                _, _, t0 = prev
                dwell = t_mono - t0
                if dwell >= self.cfg.loiter_seconds and self._cooldown_ok(
                        f"loiter_{tr.track_id}", t_mono, 4.0
                ):
                    events.append(
                        BehaviorEvent(
                            kind="loitering",
                            severity="medium",
                            message=f"Possible loitering (track {tr.track_id}) in zone ({r},{c})",
                            metadata={
                                "track_id": tr.track_id,
                                "grid": [r, c],
                                "dwell_sec": round(dwell, 1),
                            },
                        )
                    )

            sp = speeds[tr.track_id]
            if sp >= self.cfg.run_speed_px_s and self._cooldown_ok(f"run_{tr.track_id}", t_mono, 4.0):
                meta = {"track_id": tr.track_id, "speed_px_s": round(sp, 1)}
                if pose_arms_spread:
                    meta["pose_hint"] = "arms_spread"
                events.append(
                    BehaviorEvent(
                        kind="running",
                        severity="high",
                        message=f"Fast movement / possible panic (track {tr.track_id})",
                        metadata=meta,
                    )
                )

        # Fighting: pairs close + high combined speed
        n = len(tracks)
        for i in range(n):
            for j in range(i + 1, n):
                a, b = tracks[i], tracks[j]
                dist = float(np.hypot(a.cx - b.cx, a.cy - b.cy))
                if dist > self.cfg.fight_pair_dist_px:
                    continue
                sum_sp = speeds.get(a.track_id, 0) + speeds.get(b.track_id, 0)
                if sum_sp < self.cfg.fight_speed_sum:
                    continue
                pair_key = f"fight_{min(a.track_id,b.track_id)}_{max(a.track_id,b.track_id)}"
                if not self._cooldown_ok(pair_key, t_mono, 5.0):
                    continue
                events.append(
                    BehaviorEvent(
                        kind="fighting",
                        severity="critical",
                        message="Possible altercation: close proximity + rapid motion",
                        metadata={
                            "track_a": a.track_id,
                            "track_b": b.track_id,
                            "distance_px": round(dist, 1),
                            "combined_speed": round(sum_sp, 1),
                        },
                    )
                )

        return events
