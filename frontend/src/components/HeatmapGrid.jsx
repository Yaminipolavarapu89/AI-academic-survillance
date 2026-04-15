import React from "react";

/** Renders normalized 0–1 grid as pseudo heatmap (high-activity zones). */
export default function HeatmapGrid({ heatmap }) {
  if (!heatmap?.cells?.length) {
    return (
      <div className="rounded-xl border border-slate-800 bg-ink-900/40 p-4 text-sm text-slate-500">
        No occupancy data yet.
      </div>
    );
  }

  const { cells, grid_rows, grid_cols } = heatmap;

  return (
    <div className="rounded-xl border border-slate-800 bg-ink-900/50 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-200">High-activity zones</h3>
        <span className="text-xs text-slate-500">
          {grid_rows}×{grid_cols} grid
        </span>
      </div>
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${grid_cols}, minmax(0, 1fr))`,
        }}
      >
        {cells.flatMap((row, ri) =>
          row.map((v, ci) => (
            <div
              key={`${ri}-${ci}`}
              title={`Cell ${ri},${ci}: ${(v * 100).toFixed(0)}% rel.`}
              className="aspect-square rounded-sm border border-slate-800/60"
              style={{
                backgroundColor: `rgba(56, 189, 248, ${0.15 + v * 0.85})`,
              }}
            />
          ))
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Darker blue indicates more person-detection time in that region (privacy-preserving aggregate).
      </p>
    </div>
  );
}
