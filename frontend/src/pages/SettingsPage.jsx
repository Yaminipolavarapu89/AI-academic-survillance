import React, { useEffect, useMemo, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function SettingsPage() {
  const { token, isAdmin } = useAuth();

  const [privacy, setPrivacy] = useState(null);
  const [video, setVideo] = useState({ running: false, source_kind: "camera", last_error: "" });
  const [error, setError] = useState("");

  const [filePath, setFilePath] = useState("");
  const [rtspUrl, setRtspUrl] = useState("");

  async function loadPrivacy() {
    try {
      setError("");
      setPrivacy(await api.fetchPrivacy(token));
    } catch (err) {
      setError(err.message || "Failed to load privacy settings");
    }
  }

  async function loadVideoStatus() {
    try {
      const v = await api.videoStatus(token);
      setVideo(v);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    loadPrivacy();
    loadVideoStatus();
    const id = setInterval(() => loadVideoStatus(), 10000);
    return () => clearInterval(id);
  }, [token]);

  async function togglePrivacy(next) {
    if (!isAdmin) return;
    setError("");
    try {
      const res = await api.setPrivacy(token, next);
      setPrivacy(res);
    } catch (err) {
      setError(err.message || "Failed to update privacy setting");
    }
  }

  async function startCamera() {
    if (!isAdmin) return;
    setError("");
    try {
      await api.videoStart(token);
      await loadVideoStatus();
    } catch (err) {
      setError(err.message || "Failed to start camera");
    }
  }

  async function stopPipeline() {
    if (!isAdmin) return;
    setError("");
    try {
      await api.videoStop(token);
      await loadVideoStatus();
    } catch (err) {
      setError(err.message || "Failed to stop pipeline");
    }
  }

  async function startFile(e) {
    e.preventDefault();
    if (!isAdmin) return;
    setError("");
    try {
      await api.videoStartFile(token, filePath);
      await loadVideoStatus();
    } catch (err) {
      setError(err.message || "Failed to start video file");
    }
  }

  async function startRtsp(e) {
    e.preventDefault();
    if (!isAdmin) return;
    setError("");
    try {
      await api.videoStartRtsp(token, rtspUrl);
      await loadVideoStatus();
    } catch (err) {
      setError(err.message || "Failed to start RTSP stream");
    }
  }

  const privacyEnabled = privacy?.enabled ?? false;
  const privacyMode = privacy?.mode || "pixelate";

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg border border-red-800/70 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

      <section className="rounded-xl border border-slate-800 bg-ink-900/40 p-4">
        <h2 className="text-lg font-semibold text-white mb-3">Privacy Mode</h2>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-200">
              {privacyEnabled ? "ON" : "OFF"} ({privacyMode})
            </p>
            <p className="text-xs text-slate-400 mt-1">
              When ON, the backend obfuscates faces using pixelation inside detected face regions.
            </p>
          </div>
          <label className="inline-flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="w-5 h-5"
              checked={privacyEnabled}
              disabled={!isAdmin}
              onChange={(e) => togglePrivacy(e.target.checked)}
            />
            <span className="text-sm text-slate-200">{isAdmin ? "Toggle" : "Admin only"}</span>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-ink-900/40 p-4">
        <h2 className="text-lg font-semibold text-white mb-3">System Controls</h2>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span
            className={`text-xs px-2 py-1 rounded-full border ${
              video.running
                ? "border-emerald-700 text-emerald-400 bg-emerald-950/40"
                : "border-slate-700 text-slate-400"
            }`}
          >
            {video.running ? "Running" : "Stopped"} ({video.source_kind || "camera"})
          </span>
          {video.last_error && <span className="text-xs text-amber-200">{video.last_error}</span>}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-800 bg-ink-950/30 p-4">
            <h3 className="text-sm font-semibold text-slate-200 mb-3">Pipeline</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={startCamera}
                disabled={!isAdmin}
                className="flex-1 text-sm px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Start webcam
              </button>
              <button
                type="button"
                onClick={stopPipeline}
                disabled={!isAdmin}
                className="flex-1 text-sm px-3 py-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                Stop
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-ink-950/30 p-4">
            <h3 className="text-sm font-semibold text-slate-200 mb-3">Video source (admin)</h3>
            <form className="space-y-2" onSubmit={startFile}>
              <input
                className="w-full rounded border border-slate-700 bg-ink-950 px-2 py-1.5 text-xs"
                placeholder="Full video file path (e.g. C:\\videos\\classroom.mp4)"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                disabled={!isAdmin}
              />
              <button
                type="submit"
                disabled={!isAdmin}
                className="w-full rounded bg-emerald-700 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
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
                disabled={!isAdmin}
              />
              <button
                type="submit"
                disabled={!isAdmin}
                className="w-full rounded bg-sky-700 py-1.5 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-50"
              >
                Start RTSP
              </button>
            </form>
          </div>
        </div>
      </section>

      {isAdmin && <AdminRegister token={token} />}
    </div>
  );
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
    <section className="rounded-xl border border-slate-800 bg-ink-900/40 p-4">
      <h2 className="text-lg font-semibold text-white mb-3">Register user</h2>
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
        <button className="w-full rounded bg-slate-700 py-2 text-xs font-medium text-white hover:bg-slate-600" type="submit">
          Create account
        </button>
        {msg && <p className="text-xs text-slate-300">{msg}</p>}
      </form>
    </section>
  );
}

