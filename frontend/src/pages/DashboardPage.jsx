import React, { useCallback, useEffect, useRef, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import HeatmapGrid from "../components/HeatmapGrid.jsx";
import RiskPanel from "../components/RiskPanel.jsx";
import AlertCard from "../components/AlertCard.jsx";

export default function DashboardPage() {
  const { token, user } = useAuth();
  const wsRef = useRef(null);

  const [frameSrc, setFrameSrc] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [events, setEvents] = useState([]);
  const [risk, setRisk] = useState(null);
  const [heatmap, setHeatmap] = useState(null);
  const [video, setVideo] = useState({ running: false, source_kind: "camera" });
  const [error, setError] = useState("");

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
          setAlerts((prev) =>
            [
              {
                id: msg.created_at + msg.alert_type,
                alert_type: msg.alert_type,
                severity: msg.severity,
                message: msg.message,
                snapshot_base64: msg.snapshot_base64,
                metadata: msg.metadata || {},
                created_at: msg.created_at,
              },
              ...prev,
            ].slice(0, 250)
          );
          setEvents((prev) => [
            {
              id: `live-${Date.now()}`,
              event_type: "alert",
              message: msg.message,
              details: { alert_type: msg.alert_type, ...(msg.metadata || {}) },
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
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
    }, 25000);

    return () => {
      clearInterval(ping);
      ws.close();
    };
  }, [token]);

  async function refreshVideo() {
    try {
      setVideo(await api.videoStatus(token));
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    const id = setInterval(() => refreshVideo(), 10000);
    return () => clearInterval(id);
  }, [token]);

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg border border-red-800/70 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

      <div className="rounded-xl border border-slate-800 overflow-hidden bg-black/40">
        <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-ink-900/80">
          <span className="text-sm font-medium text-slate-200">Live stream</span>
          <span className="text-xs text-slate-500">
            {video.running ? "Running" : "Stopped"} ({video.source_kind || "camera"})
          </span>
        </div>
        <div className="relative aspect-video bg-black flex items-center justify-center">
          {frameSrc ? (
            <img src={frameSrc} alt="Live" className="max-h-full max-w-full object-contain" />
          ) : (
            <p className="text-sm text-slate-500 px-4 text-center">
              Waiting for frames… Start the system from Settings.
            </p>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <RiskPanel summary={risk} />
        <HeatmapGrid heatmap={heatmap} />
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <section className="xl:col-span-1 rounded-xl border border-slate-800 bg-ink-900/40 p-4 max-h-[55vh] overflow-y-auto">
          <h2 className="text-sm font-semibold text-slate-200 mb-3">Real-time alerts</h2>
          <ul className="space-y-3">
            {alerts.length === 0 && <li className="text-sm text-slate-500">No alerts yet.</li>}
            {alerts.map((a) => (
              <AlertCard key={a.id} alert={a} />
            ))}
          </ul>
        </section>

        <section className="xl:col-span-2 rounded-xl border border-slate-800 bg-ink-900/40 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-200">Event log</h2>
          </div>
          <div className="max-h-[55vh] overflow-auto">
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
        </section>
      </div>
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

