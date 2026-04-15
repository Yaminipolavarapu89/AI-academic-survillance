"""
Video capture + YOLOv8 person detection + MediaPipe pose hints + behavior rules.
Runs on a background thread; pushes WebSocket updates via StreamHub.
"""

from __future__ import annotations

import asyncio
import os
import threading
import time
from typing import Any, List, Optional, Tuple

import cv2

from app.config import get_settings
from app.database import get_database
from app.repositories import alerts_repo, events_repo, heatmap_repo, risk_repo
from app.services.behavior_engine import BehaviorEngine
from app.services.face_blur import blur_faces, frame_to_jpeg_base64
from app.services.pose_hints import arms_spread_score
from app.services.stream_hub import StreamHub, alert_message, frame_message, heatmap_message, risk_message
from app.services.tracker import SimpleCentroidTracker


class VideoProcessingService:
    """
    Owns OpenCV capture and YOLO model. Start/stop are idempotent.
    """

    def __init__(self) -> None:
        self._thread: Optional[threading.Thread] = None
        self._stop = threading.Event()
        self._yolo = None
        self._lock = threading.Lock()
        self._running = False
        self._source_kind = "camera"
        self._source_value = ""
        self._last_error = ""
        self._privacy_lock = threading.Lock()
        self._privacy_enabled = True
        self._privacy_mode = "pixelate"

    def is_running(self) -> bool:
        return self._running

    def status(self) -> dict[str, Any]:
        return {
            "running": self._running,
            "source_kind": self._source_kind,
            "source_value": self._source_value,
            "last_error": self._last_error,
        }

    def privacy_enabled(self) -> bool:
        with self._privacy_lock:
            return bool(self._privacy_enabled)

    def privacy_mode(self) -> str:
        with self._privacy_lock:
            return str(self._privacy_mode)

    def set_privacy_enabled(self, enabled: bool) -> None:
        with self._privacy_lock:
            self._privacy_enabled = bool(enabled)

    def start(self, source_kind: str = "camera", source_value: str = "") -> bool:
        with self._lock:
            if self._running:
                return True
            settings = get_settings()
            if source_kind == "camera" and settings.camera_index < 0:
                self._last_error = "Camera index disabled in env (CAMERA_INDEX < 0)"
                return False
            if source_kind == "video_file":
                if not source_value:
                    self._last_error = "Missing video file path"
                    return False
                if not os.path.exists(source_value):
                    self._last_error = f"Video file does not exist: {source_value}"
                    return False
            if source_kind == "rtsp" and not source_value:
                self._last_error = "Missing RTSP URL"
                return False
            if source_kind not in {"camera", "video_file", "rtsp"}:
                self._last_error = f"Unsupported source kind: {source_kind}"
                return False

            self._source_kind = source_kind
            self._source_value = source_value
            self._last_error = ""
            self._stop.clear()
            self._thread = threading.Thread(target=self._loop, name="VideoProcessing", daemon=True)
            self._thread.start()
            self._running = True
            return True

    def stop(self) -> None:
        with self._lock:
            self._stop.set()
            self._running = False
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=5.0)
        self._thread = None

    def _ensure_yolo(self):
        if self._yolo is None:
            from ultralytics import YOLO

            # nano model — fast for laptops; downloads weights on first use
            self._yolo = YOLO("yolov8n.pt")
        return self._yolo

    def _detect_person_boxes(self, frame: np.ndarray) -> List[Tuple[float, float, float, float]]:
        model = self._ensure_yolo()
        # class 0 = person in COCO
        results = model.predict(frame, verbose=False, classes=[0], imgsz=416)
        boxes: List[Tuple[float, float, float, float]] = []
        if not results:
            return boxes
        r = results[0]
        if r.boxes is None or len(r.boxes) == 0:
            return boxes
        for b in r.boxes.xyxy.cpu().numpy():
            x1, y1, x2, y2 = map(float, b.tolist())
            boxes.append((x1, y1, x2, y2))
        return boxes

    def _loop(self) -> None:
        settings = get_settings()
        hub = StreamHub.instance()
        loop = hub.get_loop()
        metrics = None
        try:
            from app.services.metrics import get_metrics_tracker

            metrics = get_metrics_tracker()
        except Exception:
            metrics = None
        cap_source: int | str
        if self._source_kind == "camera":
            cap_source = settings.camera_index
        else:
            cap_source = self._source_value
        cap = cv2.VideoCapture(cap_source)
        if self._source_kind == "rtsp":
            # Lower latency for network streams
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, settings.camera_width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, settings.camera_height)
        if not cap.isOpened():
            self._last_error = f"Cannot open video source: {self._source_kind}"
            self._running = False
            return

        tracker = SimpleCentroidTracker()
        engine: Optional[BehaviorEngine] = None
        frame_idx = 0
        last_frame_send = 0.0
        last_risk_send = 0.0
        last_heatmap_send = 0.0
        pending_heatmap_cells: List[Tuple[int, int]] = []

        def run_coro(coro, timeout: float = 12.0):
            if loop is None:
                return
            try:
                fut = asyncio.run_coroutine_threadsafe(coro, loop)
                fut.result(timeout=timeout)
            except Exception as e:
                print("[video] async error:", e)

        async def persist_and_push_alert(ev, snapshot_b64: str | None):
            db = get_database()
            doc = await alerts_repo.insert_alert(
                db,
                alert_type=ev.kind,
                severity=ev.severity,
                message=ev.message,
                snapshot_base64=snapshot_b64,
                metadata=ev.metadata,
            )
            await events_repo.log_event(
                db,
                event_type="alert",
                message=ev.message,
                details={"alert_type": ev.kind, **ev.metadata},
            )
            risk = await risk_repo.update_risk_on_alert(db, ev.kind)
            created = doc["created_at"]
            created_iso = created.isoformat() if hasattr(created, "isoformat") else str(created)
            await hub.broadcast_json(
                alert_message(
                    ev.kind,
                    ev.severity,
                    ev.message,
                    snapshot_b64,
                    ev.metadata,
                    created_iso,
                )
            )
            await hub.broadcast_json(
                risk_message(
                    float(risk["current_score"]),
                    {k: float(v) for k, v in risk["breakdown"].items()},
                )
            )

        async def flush_heatmap_cells(cells: List[Tuple[int, int]]):
            if not cells:
                return
            db = get_database()
            await heatmap_repo.increment_many(db, cells, amount=0.5)

        async def push_risk_snapshot():
            db = get_database()
            st = await risk_repo.get_risk_state(db)
            await hub.broadcast_json(
                risk_message(
                    float(st.get("current_score", 0)),
                    {k: float(v) for k, v in (st.get("breakdown") or {}).items()},
                )
            )

        async def push_heatmap_snapshot():
            db = get_database()
            g = await heatmap_repo.get_grid(db)
            await hub.broadcast_json(
                heatmap_message(
                    g["rows"],
                    g["cols"],
                    heatmap_repo.normalize_cells(g["cells"]),
                )
            )

        try:
            while not self._stop.is_set():
                ok, frame = cap.read()
                if not ok or frame is None:
                    if self._source_kind == "video_file":
                        # End of file: stop gracefully.
                        break
                    time.sleep(0.05)
                    continue

                h, w = frame.shape[:2]
                if engine is None:
                    engine = BehaviorEngine(w, h)

                frame_idx += 1
                if frame_idx % max(1, settings.process_frame_stride) != 0:
                    continue

                frame_start = time.monotonic()
                boxes = self._detect_person_boxes(frame)
                detections_count = len(boxes)
                tracks = tracker.update(boxes, frame_idx)

                t_mono = time.monotonic()
                pose_spread = False
                if frame_idx % 6 == 0:
                    try:
                        pose_spread, _ = arms_spread_score(frame)
                    except Exception:
                        pose_spread = False

                events = engine.analyze(tracks, t_mono, pose_arms_spread=pose_spread)

                for tr in tracks:
                    r, c = engine._cell(tr.cx, tr.cy)  # noqa: SLF001
                    pending_heatmap_cells.append((r, c))

                now_wall = time.time()

                privacy_on = self.privacy_enabled()
                need_preview = now_wall - last_frame_send >= 0.2
                need_alert_snap = len(events) > 0

                # Obfuscate only when needed.
                display_frame = frame
                if privacy_on and (need_preview or need_alert_snap):
                    display_frame = blur_faces(frame, scale=0.7, intensity=0.7, mode="pixelate")

                # ~5 FPS preview (within 3–5 s alert latency budget for the pipeline)
                if need_preview:
                    b64 = frame_to_jpeg_base64(display_frame, quality=60)
                    if b64:
                        hub.schedule_broadcast(frame_message(b64))
                    last_frame_send = now_wall

                if now_wall - last_risk_send >= 3.0:
                    run_coro(push_risk_snapshot())
                    last_risk_send = now_wall

                if now_wall - last_heatmap_send >= 4.0:
                    cells_copy = pending_heatmap_cells[:]
                    pending_heatmap_cells.clear()

                    async def _flush_and_push():
                        await flush_heatmap_cells(cells_copy)
                        await push_heatmap_snapshot()

                    run_coro(_flush_and_push())
                    last_heatmap_send = now_wall

                for ev in events:
                    snap = frame_to_jpeg_base64(display_frame, quality=72)
                    run_coro(persist_and_push_alert(ev, snap or None))

                if metrics is not None:
                    response_time_ms = (time.monotonic() - frame_start) * 1000.0
                    metrics.record_frame(
                        detections_count=detections_count,
                        events_count=len(events),
                        response_time_ms=response_time_ms,
                    )

        finally:
            cap.release()
            self._running = False


# singleton accessor
_service = VideoProcessingService()


def get_video_service() -> VideoProcessingService:
    return _service
