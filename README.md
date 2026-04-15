# AI Powered Smart Academic Surveillance System with Behavioral Intelligence

End-to-end student-friendly demo: **FastAPI** backend (YOLOv8 + MediaPipe + OpenCV + MongoDB + WebSockets) and **React (Vite) + Tailwind** dashboard with JWT auth (admin / user), live privacy-obfuscated video, alerts, event logs, risk score, and a grid heatmap.

## Folder structure

```
ai academic survillance/
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, WebSocket
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py      # JWT + role dependencies
│   │   ├── auth/
│   │   ├── models/schemas.py
│   │   ├── repositories/        # MongoDB access
│   │   ├── routers/             # REST API
│   │   └── services/            # Video, YOLO, pose, behavior, stream hub
│   └── scripts/
│       └── init_admin.py        # Seed first admin user
└── frontend/
    ├── package.json
    ├── vite.config.js           # Proxies /api and /ws to backend
    ├── tailwind.config.js
    └── src/
        ├── App.jsx
        ├── pages/
        │   ├── DashboardPage.jsx
        │   ├── AlertsPage.jsx
        │   ├── AnalyticsPage.jsx
        │   ├── SettingsPage.jsx
        │   └── PerformancePage.jsx
        ├── api/client.js
        ├── context/AuthContext.jsx
        ├── components/
        │   ├── PageShell.jsx
        │   └── AlertCard.jsx
```

## Prerequisites

- **Python 3.10+**
- **Node.js 18+** and npm
- **MongoDB** running locally (or set `MONGODB_URI` in `.env`)
- **Webcam** on the machine that runs the backend (OpenCV `VideoCapture`)

## Setup

### 1. MongoDB

Start MongoDB (default `mongodb://localhost:27017`).

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit .env — set JWT_SECRET_KEY and optionally CAMERA_INDEX (-1 to disable auto-start)
python -m scripts.init_admin admin yourpassword
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Notes:

- First YOLO run downloads `yolov8n.pt` (~6 MB).
- If you have no camera or run the API on a headless server, set `CAMERA_INDEX=-1` in `.env` and use admin controls in the UI to start a **video file** or **RTSP** source.

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** — the dev server proxies API and WebSocket traffic to **http://127.0.0.1:8000**.

Log in with the admin user you created. **Admin** can **Start/Stop** the pipeline, toggle **Privacy Mode**, and register new users. **User** role can view analytics and alerts but cannot change system privacy controls.

## API overview

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/login` | — | JWT access token |
| GET | `/api/auth/me` | Bearer | Current profile |
| POST | `/api/auth/register` | Admin | Create user |
| GET | `/api/alerts` | Bearer | Alert history |
| GET | `/api/events` | Bearer | Event log |
| GET | `/api/risk/summary` | Bearer | Risk score + history |
| GET | `/api/risk/heatmap` | Bearer | Grid heatmap |
| GET | `/api/video/status` | Bearer | Pipeline status |
| GET | `/api/settings/privacy` | Bearer | Privacy mode (ON/OFF) |
| POST | `/api/settings/privacy` | Admin | Update privacy mode |
| GET | `/api/metrics` | Bearer | Model performance metrics |
| POST | `/api/video/start` | Admin | Start capture + inference |
| POST | `/api/video/start-file` | Admin | Start from local video file path |
| POST | `/api/video/start-rtsp` | Admin | Start from RTSP URL |
| POST | `/api/video/stop` | Admin | Stop pipeline |
| WS | `/ws/stream?token=<JWT>` | Query token | Frames, alerts, risk, heatmap |

## Behavior detection (hybrid)

- **Rule-based:** proximity + motion for possible **fighting**, dwell time in a grid cell for **loitering**, high centroid speed for **running / panic**.
- **Model hint:** MediaPipe pose checks for **arms spread** to bias running/panic-style events (lightweight “ML layer”).

Alerts are **rate-limited** (about **3–5 seconds** per track/event key) so the UI and DB are not flooded. Snapshots attached to alerts are **privacy-obfuscated** on the server before encoding.

## Privacy & security

- **Privacy Mode** (frontend toggle in `Settings`):
  - When ON, the backend obfuscates detected faces using **pixelation** (inside detected face ROIs).
  - When OFF, the system streams the normal video (no face obfuscation).
- Haar-cascade face detection is used as a lightweight student-friendly face detector.
- **JWT** authentication; **admin** vs **user** for registration and camera control.

## Production notes (out of scope for class demo)

- Use strong `JWT_SECRET_KEY`, HTTPS, reverse proxy, and rate limiting.
- Store large snapshots in object storage, not only in MongoDB documents.
- Consider dedicated inference workers and GPU for higher FPS.

## License

Educational / demonstration use.
