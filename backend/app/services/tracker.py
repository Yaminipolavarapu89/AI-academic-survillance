"""Simple centroid tracker: stable integer IDs across frames for rule-based behavior."""

from dataclasses import dataclass, field
from typing import Dict, List, Tuple

import numpy as np


@dataclass
class TrackedPerson:
    track_id: int
    cx: float
    cy: float
    bbox: Tuple[float, float, float, float]  # x1,y1,x2,y2
    last_seen_frame: int


@dataclass
class SimpleCentroidTracker:
    """
    Greedy nearest-neighbor matching of detections to existing tracks.
    Good enough for a classroom demo with a few people.
    """

    max_dist: float = 80.0
    max_miss: int = 15
    _next_id: int = 1
    _tracks: Dict[int, TrackedPerson] = field(default_factory=dict)

    def update(self, boxes_xyxy: List[Tuple[float, float, float, float]], frame_idx: int) -> List[TrackedPerson]:
        # boxes: list of (x1,y1,x2,y2)
        detections = []
        for (x1, y1, x2, y2) in boxes_xyxy:
            cx = (x1 + x2) / 2.0
            cy = (y1 + y2) / 2.0
            detections.append((cx, cy, (x1, y1, x2, y2)))

        assigned_tracks = set()
        assigned_dets = set()
        matches: List[Tuple[int, int, float]] = []

        tid_list = list(self._tracks.keys())
        for di, (dcx, dcy, dbbox) in enumerate(detections):
            best_tid = None
            best_d = self.max_dist + 1
            for tid in tid_list:
                if tid in assigned_tracks:
                    continue
                t = self._tracks[tid]
                d = float(np.hypot(dcx - t.cx, dcy - t.cy))
                if d < best_d:
                    best_d = d
                    best_tid = tid
            if best_tid is not None and best_d <= self.max_dist:
                matches.append((best_tid, di, best_d))

        matches.sort(key=lambda x: x[2])
        final_pairs = []
        used_t, used_d = set(), set()
        for tid, di, _ in matches:
            if tid in used_t or di in used_d:
                continue
            used_t.add(tid)
            used_d.add(di)
            final_pairs.append((tid, di))

        for tid, di in final_pairs:
            dcx, dcy, dbbox = detections[di]
            self._tracks[tid] = TrackedPerson(
                track_id=tid, cx=dcx, cy=dcy, bbox=dbbox, last_seen_frame=frame_idx
            )
            assigned_tracks.add(tid)
            assigned_dets.add(di)

        for di, (dcx, dcy, dbbox) in enumerate(detections):
            if di in assigned_dets:
                continue
            tid = self._next_id
            self._next_id += 1
            self._tracks[tid] = TrackedPerson(
                track_id=tid, cx=dcx, cy=dcy, bbox=dbbox, last_seen_frame=frame_idx
            )

        stale = [tid for tid, t in self._tracks.items() if frame_idx - t.last_seen_frame > self.max_miss]
        for tid in stale:
            del self._tracks[tid]

        return list(self._tracks.values())
