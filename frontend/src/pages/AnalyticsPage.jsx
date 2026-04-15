import React, { useEffect, useMemo, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Bar, Line } from "react-chartjs-2";
import "chart.js/auto";

function timeLabel(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  } catch {
    return String(iso).slice(11, 16);
  }
}

export default function AnalyticsPage() {
  const { token } = useAuth();
  const [risk, setRisk] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      setError("");
      const [r, e] = await Promise.all([api.fetchRiskSummary(token), api.fetchEvents(token, 500)]);
      setRisk(r);
      setEvents(e);
    } catch (err) {
      setError(err.message || "Failed to load analytics");
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(() => load(), 20000);
    return () => clearInterval(id);
  }, [token]);

  const riskLine = useMemo(() => {
    const hist = risk?.recent_history || [];
    const labels = hist.map((h) => timeLabel(h.created_at));
    const points = hist.map((h) => h.score);

    return {
      labels,
      datasets: [
        {
          label: "Risk score",
          data: points,
          borderColor: "#38bdf8",
          backgroundColor: "rgba(56, 189, 248, 0.15)",
          tension: 0.35,
        },
      ],
    };
  }, [risk]);

  const frequencyBar = useMemo(() => {
    const alertEvents = (events || []).filter((e) => e.event_type === "alert");
    const now = Date.now();
    const windowMs = 30 * 60 * 1000; // last 30 minutes
    const bucketCount = 12; // ~2.5 minute bins
    const step = windowMs / bucketCount;

    const buckets = new Array(bucketCount).fill(0);
    const bucketLabels = new Array(bucketCount).fill("");

    for (let i = 0; i < bucketCount; i++) {
      const start = now - windowMs + i * step;
      bucketLabels[i] = new Date(start).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    }

    for (const ev of alertEvents) {
      const t = new Date(ev.created_at).getTime();
      if (Number.isNaN(t) || t < now - windowMs) continue;
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((t - (now - windowMs)) / step)));
      buckets[idx] += 1;
    }

    return {
      labels: bucketLabels,
      datasets: [
        {
          label: "Alerts frequency",
          data: buckets,
          backgroundColor: "rgba(56, 189, 248, 0.35)",
          borderColor: "#38bdf8",
          borderWidth: 1,
        },
      ],
    };
  }, [events]);

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg border border-red-800/70 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

      <div className="rounded-xl border border-slate-800 bg-ink-900/40 p-4">
        <h2 className="text-lg font-semibold text-white mb-1">Risk score graph</h2>
        <p className="text-xs text-slate-400">Based on recent risk state updates.</p>
        <div className="mt-4">
          <Line data={riskLine} options={{ responsive: true, plugins: { legend: { display: true } } }} />
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-ink-900/40 p-4">
        <h2 className="text-lg font-semibold text-white mb-1">Event frequency</h2>
        <p className="text-xs text-slate-400">Counts of alert events in the last 30 minutes.</p>
        <div className="mt-4">
          <Bar data={frequencyBar} options={{ responsive: true, plugins: { legend: { display: false } } }} />
        </div>
      </div>

      <div className="text-xs text-slate-400">
        Note: “True labels” are not available for student demos, so the dashboard uses accumulated system alerts + risk state.
      </div>
    </div>
  );
}

