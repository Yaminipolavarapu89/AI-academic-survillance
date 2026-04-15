import React, { useCallback, useEffect, useRef, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import HeatmapGrid from "./HeatmapGrid.jsx";
import RiskPanel from "./RiskPanel.jsx";

export default function Dashboard() {
  const { token, user, logout, isAdmin } = useAuth();
  const [frameSrc, setFrameSrc] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [events, setEvents] = useState([]);
  const [risk, setRisk] = useState(null);
  const [heatmap, setHeatmap] = useState(null);
  const [video, setVideo] = useState({ running: false });
  const [error, setError] = useState("");
  const [filePath, setFilePath] = useState("");
  const [rtspUrl, setRtspUrl] = useState("");
  const wsRef = useRef(null);

  const loadStatic = useCallback(async () => {
    try {
      const [a, e, r, h, v] = await Promise.all([
        api.fetchAlerts(token),
        api.fetchEvents(token),
        api.fetchRiskSummary(token),
        api.fetchHeatmap(token),
        api.videoStatus(token),
      ]);
      setAlerts(a);
      setEvents(e);
      setRisk(r);
      setHeatmap(h);
      setVideo(v);
    } catch (err) {
      setError(err.message || "Failed to load data");
    }
  }, [token]);

  useEffect(() => {
    loadStatic();
  }, [loadStatic]);

  useEffect(() => {
    const id = setInterval(() => {
      api.fetchRiskSummary(token).then(setRisk).catch(() => {});
    }, 20000);
    return () => clearInterval(id);
  }, [token]);

  useEffect(() => {
    const url = api.streamWebSocketUrl(token);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "frame" && msg.image_base64) {
          setFrameSrc(`data:image/jpeg;base64,${msg.image_base64}`);
        }
        if (msg.type === "alert") {
          const row = {
            id: msg.created_at + msg.alert_type,
            alert_type: msg.alert_type,
            severity: msg.severity,
            message: msg.message,
            snapshot_base64: msg.snapshot_base64,
            metadata: msg.metadata || {},
            created_at: msg.created_at,
          };
          setAlerts((prev) => [row, ...prev].slice(0, 200));
          setEvents((prev) => [
            {
              id: `live-${Date.now()}`,
              event_type: "alert",
              message: msg.message,
              details: { alert_type: msg.alert_type, ...msg.metadata },
              created_at: msg.created_at,
            },
            ...prev,
          ]);
        }
        if (msg.type === "risk") {
          setRisk((prev) => {
            const hist = [...(prev?.recent_history || [])];
            hist.push({
              created_at: new Date().toISOString(),
              score: msg.current_score,
              breakdown: msg.breakdown,
            });
            return {
              ...(prev || {}),
              current_score: msg.current_score,
              score_breakdown: msg.breakdown,
              recent_history: hist.slice(-30),
            };
          });
        }
        if (msg.type === "heatmap") {
          setHeatmap({
            grid_rows: msg.grid_rows,
            grid_cols: msg.grid_cols,
            cells: msg.cells,
          });
        }
      } catch {
        /* ignore malformed */
      }
    };

    ws.onerror = () => setError("WebSocket error — check backend is running");
    const ping = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);

    return () => {
      clearInterval(ping);
      ws.close();
    };
  }, [token]);

  async function onStart() {
    setError("");
    try {
      await api.videoStart(token);
      setVideo(await api.videoStatus(token));
    } catch (e) {
      setError(e.message);
    }
  }

  async function onStop() {
    setError("");
    try {
      await api.videoStop(token);
      setVideo(await api.videoStatus(token));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="min-h-screen bg-ink-950">
      <header className="border-b border-slate-800 bg-ink-900/60 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-white">Smart Academic Surveillance</h1>
            <p className="text-xs text-slate-500">
              Logged in as <span className="text-slate-300">{user?.username}</span> ({user?.role})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-xs px-2 py-1 rounded-full border ${
                video.running
                  ? "border-emerald-700 text-emerald-400 bg-emerald-950/40"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              Pipeline {video.running ? "live" : "stopped"} ({video.source_kind || "camera"})
            </span>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={onStart}
                  className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  Start
                </button>
                <button
                  type="button"
                  onClick={onStop}
                  className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
                >
                  Stop
                </button>
              </>
            )}
            <button
              type="button"
              onClick={logout}
              className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              Log out
            </button>
          </div>
        </div>
        {error && <div className="px-4 pb-2 text-sm text-danger max-w-7xl mx-auto">{error}</div>}
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 space-y-4">
          <div className="rounded-xl border border-slate-800 overflow-hidden bg-black/40">
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-ink-900/80">
              <span className="text-sm font-medium text-slate-200">Live stream (faces blurred server-side)</span>
              <span className="text-xs text-slate-500">YOLOv8 + MediaPipe + rules</span>
            </div>
            <div className="relative aspect-video bg-black flex items-center justify-center">
              {frameSrc ? (
                <img src={frameSrc} alt="Live" className="max-h-full max-w-full object-contain" />
              ) : (
                <p className="text-sm text-slate-500 px-4 text-center">
                  Waiting for frames… Ensure the backend camera is started and WebSocket is connected.
                </p>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <RiskPanel summary={risk} />
            <HeatmapGrid heatmap={heatmap} />
          </div>
        </section>

        <aside className="space-y-4">
          {isAdmin && <SourceControls token={token} setError={setError} setVideo={setVideo} filePath={filePath} setFilePath={setFilePath} rtspUrl={rtspUrl} setRtspUrl={setRtspUrl} />}
          <div className="rounded-xl border border-slate-800 bg-ink-900/50 p-4 max-h-[40vh] overflow-y-auto">
            <h2 className="text-sm font-semibold text-slate-200 mb-3">Live alerts</h2>
            <ul className="space-y-3">
              {alerts.length === 0 && <li className="text-sm text-slate-500">No alerts yet.</li>}
              {alerts.map((a) => (
                <li
                  key={a.id}
                  className="rounded-lg border border-slate-800 bg-ink-950/60 p-3 text-sm"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-accent capitalize">{a.alert_type}</span>
                    <span className="text-xs text-slate-500">{formatTime(a.created_at)}</span>
                  </div>
                  <p className="text-slate-300 mt-1">{a.message}</p>
                  {a.snapshot_base64 && (
                    <img
                      src={`data:image/jpeg;base64,${a.snapshot_base64}`}
                      alt="snapshot"
                      className="mt-2 rounded border border-slate-800 max-h-28 object-cover w-full"
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-800 bg-ink-900/50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800">
              <h2 className="text-sm font-semibold text-slate-200">Event log</h2>
            </div>
            <div className="max-h-[50vh] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-ink-900 text-slate-500 uppercase tracking-wide">
                  <tr>
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 text-slate-500 whitespace-nowrap font-mono">
                        {formatTime(ev.created_at)}
                      </td>
                      <td className="px-3 py-2 text-accent capitalize">{ev.event_type}</td>
                      <td className="px-3 py-2 text-slate-300">{ev.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {isAdmin && <AdminRegister token={token} />}
        </aside>
      </main>
    </div>
  );
}

function formatTime(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return String(iso).slice(11, 19);
  }
}

function AdminRegister({ token }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("user");
  const [msg, setMsg] = useState("");

  async function submit(e) {
    e.preventDefault();
    setMsg("");
    try {
      await api.registerUser(token, { username, password, role });
      setMsg(`Created ${username}`);
      setUsername("");
      setPassword("");
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-ink-900/50 p-4">
      <h3 className="text-sm font-semibold text-slate-200 mb-2">Register user (admin)</h3>
      <form className="space-y-2" onSubmit={submit}>
        <input
          className="w-full rounded border border-slate-700 bg-ink-950 px-2 py-1.5 text-xs"
          placeholder="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          type="password"
          className="w-full rounded border border-slate-700 bg-ink-950 px-2 py-1.5 text-xs"
          placeholder="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <select
          className="w-full rounded border border-slate-700 bg-ink-950 px-2 py-1.5 text-xs"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="user">user</option>
          <option value="admin">admin</option>
        </select>
        <button
          type="submit"
          className="w-full rounded bg-slate-700 py-1.5 text-xs font-medium text-white hover:bg-slate-600"
        >
          Create account
        </button>
        {msg && <p className="text-xs text-slate-400">{msg}</p>}
      </form>
    </div>
  );
}

function SourceControls({ token, setError, setVideo, filePath, setFilePath, rtspUrl, setRtspUrl }) {
  async function startFile(e) {
    e.preventDefault();
    setError("");
    try {
      await api.videoStartFile(token, filePath);
      setVideo(await api.videoStatus(token));
    } catch (err) {
      setError(err.message);
    }
  }

  async function startRtsp(e) {
    e.preventDefault();
    setError("");
    try {
      await api.videoStartRtsp(token, rtspUrl);
      setVideo(await api.videoStatus(token));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-ink-900/50 p-4">
      <h3 className="text-sm font-semibold text-slate-200 mb-2">Video source (admin)</h3>
      <form className="space-y-2" onSubmit={startFile}>
        <input
          className="w-full rounded border border-slate-700 bg-ink-950 px-2 py-1.5 text-xs"
          placeholder="Full video file path (e.g. C:\\videos\\classroom.mp4)"
          value={filePath}
          onChange={(e) => setFilePath(e.target.value)}
        />
        <button
          type="submit"
          className="w-full rounded bg-emerald-700 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
        >
          Start from file
        </button>
      </form>
      <form className="space-y-2 mt-3" onSubmit={startRtsp}>
        <input
          className="w-full rounded border border-slate-700 bg-ink-950 px-2 py-1.5 text-xs"
          placeholder="RTSP URL (e.g. rtsp://user:pass@ip:554/stream)"
          value={rtspUrl}
          onChange={(e) => setRtspUrl(e.target.value)}
        />
        <button
          type="submit"
          className="w-full rounded bg-sky-700 py-1.5 text-xs font-medium text-white hover:bg-sky-600"
        >
          Start RTSP
        </button>
      </form>
    </div>
  );
}
