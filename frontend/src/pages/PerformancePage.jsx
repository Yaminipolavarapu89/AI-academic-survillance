import React, { useEffect, useMemo, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Bar, Doughnut } from "react-chartjs-2";
import "chart.js/auto";

function fmtInt(n) {
  if (n === null || n === undefined) return "—";
  return Number(n).toLocaleString();
}

function fmtMs(n) {
  if (n === null || n === undefined) return "—";
  return `${Number(n).toFixed(1)} ms`;
}

export default function PerformancePage() {
  const { token } = useAuth();
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      setError("");
      const m = await api.fetchMetrics(token);
      setMetrics(m);
    } catch (err) {
      setError(err.message || "Failed to load metrics");
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(() => load(), 20000);
    return () => clearInterval(id);
  }, [token]);

  const accuracyDoughnut = useMemo(() => {
    const tp = metrics?.true_positives ?? 0;
    const fp = metrics?.false_positives ?? 0;
    return {
      labels: ["True positives", "False positives"],
      datasets: [
        {
          data: [tp, fp],
          backgroundColor: ["rgba(34, 197, 94, 0.9)", "rgba(248, 113, 113, 0.9)"],
          borderColor: ["rgba(34, 197, 94, 1)", "rgba(248, 113, 113, 1)"],
          borderWidth: 1,
        },
      ],
    };
  }, [metrics]);

  const volumeBars = useMemo(() => {
    return {
      labels: ["Frames", "Detections", "Alerts generated"],
      datasets: [
        {
          label: "Counts",
          data: [
            metrics?.total_frames_processed ?? 0,
            metrics?.total_detections ?? 0,
            metrics?.alerts_generated ?? 0,
          ],
          backgroundColor: ["rgba(56, 189, 248, 0.55)"],
        },
      ],
    };
  }, [metrics]);

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg border border-red-800/70 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

      <section className="rounded-xl border border-slate-800 bg-ink-900/40 p-4">
        <h2 className="text-lg font-semibold text-white mb-3">Model performance monitoring</h2>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-800 bg-ink-950/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Detection accuracy</p>
                <p className="text-3xl font-bold text-accent">{metrics ? `${metrics.detection_accuracy_percent.toFixed(1)}%` : "—"}</p>
              </div>
              <div className="w-28 h-28">
                <Doughnut data={accuracyDoughnut} options={{ plugins: { legend: { display: false } } }} />
              </div>
            </div>

            <div className="mt-4 text-sm text-slate-200 space-y-1">
              <div className="flex justify-between gap-3">
                <span>True positives</span>
                <span className="text-emerald-200 font-mono">{fmtInt(metrics?.true_positives)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span>False positives</span>
                <span className="text-red-200 font-mono">{fmtInt(metrics?.false_positives)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-ink-950/30 p-4">
            <p className="text-xs text-slate-400 uppercase tracking-wide">Average response time</p>
            <p className="text-3xl font-bold text-sky-400 mt-1">{metrics ? fmtMs(metrics.average_response_time_ms) : "—"}</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat label="Frames" value={fmtInt(metrics?.total_frames_processed)} />
              <Stat label="Detections" value={fmtInt(metrics?.total_detections)} />
              <Stat label="Alerts" value={fmtInt(metrics?.alerts_generated)} />
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-ink-950/30 p-4">
          <h3 className="text-sm font-semibold text-slate-200 mb-3">Volume overview</h3>
          <Bar data={volumeBars} options={{ responsive: true, plugins: { legend: { display: false } } }} />
        </div>

        <p className="text-xs text-slate-500 mt-3">
          TP/FP accuracy is estimated using a simple heuristic (student-friendly) because ground truth labels are not available.
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-800/70 bg-ink-900/30 p-3">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="text-sm font-mono text-slate-100 mt-1">{value}</div>
    </div>
  );
}

