import React from "react";

/**
 * Simple risk visualization: headline score + stacked breakdown bars + sparkline from history.
 */
export default function RiskPanel({ summary }) {
  if (!summary) {
    return (
      <div className="rounded-xl border border-slate-800 bg-ink-900/50 p-4 text-sm text-slate-500">
        Loading risk metrics…
      </div>
    );
  }

  const breakdown = summary.score_breakdown || {};
  const keys = Object.keys(breakdown);
  const maxPart = Math.max(1, ...keys.map((k) => breakdown[k]));

  const hist = summary.recent_history || [];
  const scores = hist.map((h) => h.score);

  return (
    <div className="rounded-xl border border-slate-800 bg-ink-900/50 p-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Composite risk</p>
          <p className="text-4xl font-bold text-accent">{summary.current_score?.toFixed(1) ?? "0"}</p>
        </div>
        <div className="flex-1 max-w-[200px]">
          <p className="text-xs text-slate-500 mb-1">Recent trend</p>
          <Sparkline values={scores} />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {keys.map((k) => (
          <div key={k}>
            <div className="flex justify-between text-xs text-slate-400 mb-0.5">
              <span className="capitalize">{k}</span>
              <span>{breakdown[k].toFixed(1)}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-600 to-accent"
                style={{ width: `${(breakdown[k] / maxPart) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Sparkline({ values }) {
  if (!values.length) {
    return <div className="h-12 rounded bg-slate-800/80" />;
  }
  const w = 200;
  const h = 48;
  const min = Math.min(...values);
  const max = Math.max(...values, 1);
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * w;
      const y = h - ((v - min) / (max - min || 1)) * (h - 4) - 2;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} className="text-accent">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        points={pts}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
