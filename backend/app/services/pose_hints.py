"""Lightweight MediaPipe pose pass for optional behavior hints (hybrid ML layer)."""

from typing import Tuple

import cv2
import numpy as np

# Lazy init to avoid slow import on modules that do not need pose
_pose = None


def _get_pose():
    global _pose
    if _pose is None:
        import mediapipe as mp

        _pose = mp.solutions.pose.Pose(
            static_image_mode=False,
            model_complexity=0,
            enable_segmentation=False,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
    return _pose


def arms_spread_score(frame_bgr: np.ndarray) -> Tuple[bool, float]:
    """
    Returns (spread_bool, raw_score). Heuristic: horizontal wrist distance vs shoulder width.
    """
    if frame_bgr is None or frame_bgr.size == 0:
        return False, 0.0

    h, w = frame_bgr.shape[:2]
    small = cv2.resize(frame_bgr, (320, int(320 * h / max(1, w))))
    rgb = cv2.cvtColor(small, cv2.COLOR_BGR2RGB)
    pose = _get_pose()
    res = pose.process(rgb)
    if not res.pose_landmarks:
        return False, 0.0

    lm = res.pose_landmarks.landmark
    # MediaPipe indices: 11 L shoulder, 12 R shoulder, 15 L wrist, 16 R wrist
    def get_xy(idx):
        p = lm[idx]
        return p.x * small.shape[1], p.y * small.shape[0]

    lsx, lsy = get_xy(11)
    rsx, rsy = get_xy(12)
    lwx, lwy = get_xy(15)
    rwx, rwy = get_xy(16)

    shoulder_w = abs(rsx - lsx) + 1e-6
    wrist_w = abs(rwx - lwx)
    ratio = wrist_w / shoulder_w
    # Raised / spread arms: wrists wider than shoulders
    spread = ratio > 1.35
    return spread, float(ratio)
