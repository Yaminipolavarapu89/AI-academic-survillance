import React from "react";

const severityClasses = (severity) => {
  const s = (severity || "").toLowerCase();
  // Backend uses: medium, high, critical (student-friendly mapping).
  if (s === "critical" || s === "high") {
    return {
      container: "border-red-800/80 bg-red-950/30",
      badge: "text-red-200 border-red-700",
    };
  }
  if (s === "medium") {
    return {
      container: "border-yellow-800/80 bg-yellow-950/25",
      badge: "text-yellow-200 border-yellow-700",
    };
  }
  return {
    container: "border-emerald-800/70 bg-emerald-950/20",
    badge: "text-emerald-200 border-emerald-700",
  };
};

export default function AlertCard({ alert }) {
  const sev = alert?.severity || "low";
  const cls = severityClasses(sev);

  return (
    <li className={`rounded-lg border ${cls.container} p-3 text-sm`}>
      <div className="flex justify-between gap-2">
        <span className={`text-xs px-2 py-1 rounded-full border ${cls.badge} capitalize`}>
          {alert?.alert_type || "event"}
        </span>
        <span className="text-xs text-slate-300 font-mono">{formatTime(alert?.created_at)}</span>
      </div>
      <p className="text-slate-200 mt-2 leading-snug">{alert?.message}</p>
      {alert?.snapshot_base64 && (
        <img
          src={`data:image/jpeg;base64,${alert.snapshot_base64}`}
          alt="snapshot"
          className="mt-2 rounded border border-slate-800 max-h-28 object-cover w-full"
        />
      )}
      <div className="mt-2 text-[11px] text-slate-400">
        Severity: <span className="text-slate-300">{sev}</span>
      </div>
    </li>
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

