"""Privacy-preserving face obfuscation.

We blur/pixelate ONLY the detected face ROIs (not the entire frame).
The default mode is pixelation because it preserves usability better.
"""

from typing import Tuple

import cv2
import numpy as np

# Load once — bundled with OpenCV
_cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
_face_cascade = cv2.CascadeClassifier(_cascade_path)


def _pixelate_roi(roi: np.ndarray, block: int) -> np.ndarray:
    """Pixelate ROI by downscaling then nearest-upscaling."""
    h, w = roi.shape[:2]
    # Avoid divide-by-zero; block is "how many pixels per square" (roughly).
    small_w = max(1, w // max(1, block))
    small_h = max(1, h // max(1, block))
    tmp = cv2.resize(roi, (small_w, small_h), interpolation=cv2.INTER_LINEAR)
    return cv2.resize(tmp, (w, h), interpolation=cv2.INTER_NEAREST)


def _gaussian_blur_roi(roi: np.ndarray, kernel_size: int) -> np.ndarray:
    """Gaussian blur ROI with odd kernel size."""
    k = max(3, int(kernel_size))
    if k % 2 == 0:
        k += 1
    # sigma=0 lets OpenCV infer from kernel size
    return cv2.GaussianBlur(roi, (k, k), 0)


def blur_faces(
    frame: np.ndarray,
    scale: float = 0.7,
    intensity: float = 0.7,
    mode: str = "pixelate",
) -> np.ndarray:
    """Detect faces then obfuscate ROIs.

    Args:
      frame: BGR frame.
      scale: Downscale factor for face detection only (output ROI mapping is corrected).
      intensity: 0..1 (higher => more obfuscation).
      mode: "pixelate" (preferred) or "gaussian".
    """
    if frame is None or frame.size == 0:
        return frame

    out = frame.copy()
    h, w = out.shape[:2]
    small_w = max(1, int(w * scale))
    small_h = max(1, int(h * scale))
    gray = cv2.cvtColor(out, cv2.COLOR_BGR2GRAY)
    small = cv2.resize(gray, (small_w, small_h))

    # Slightly tighter parameters for better box stability.
    faces = _face_cascade.detectMultiScale(
        small,
        scaleFactor=1.06,
        minNeighbors=3,
        minSize=(20, 20),
    )

    for (sx, sy, sw, sh) in faces:
        x = int(sx / max(1e-6, scale))
        y = int(sy / max(1e-6, scale))
        fw = int(sw / max(1e-6, scale))
        fh = int(sh / max(1e-6, scale))
        x2, y2 = min(w, x + fw), min(h, y + fh)
        x, y = max(0, x), max(0, y)
        roi = out[y:y2, x:x2]
        if roi.size == 0:
            continue

        # Map intensity -> obfuscation strength.
        # Pixelation block grows with intensity, keeping visual structure readable.
        i = float(np.clip(intensity, 0.0, 1.0))
        if mode == "gaussian":
            kernel = 3 + i * 41
            out[y:y2, x:x2] = _gaussian_blur_roi(roi, kernel)
        else:
            block = 6 + i * 28  # 6..34
            out[y:y2, x:x2] = _pixelate_roi(roi, int(block))
    return out


def frame_to_jpeg_base64(frame: np.ndarray, quality: int = 65) -> str:
    import base64

    ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("ascii")
