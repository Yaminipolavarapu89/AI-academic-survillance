import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import AlertCard from "../components/AlertCard.jsx";

export default function AlertsPage() {
  const { token } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      setError("");
      const a = await api.fetchAlerts(token, 500);
      setAlerts(a);
    } catch (err) {
      setError(err.message || "Failed to load alerts");
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(() => load(), 15000);
    return () => clearInterval(id);
  }, [token]);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">All detected incidents</h2>
          <p className="text-xs text-slate-400">Color indicates risk severity.</p>
        </div>
        {alerts.length > 0 && <div className="text-xs text-slate-400">{alerts.length} alerts</div>}
      </div>

      {error && <div className="rounded-lg border border-red-800/70 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

      <section className="rounded-xl border border-slate-800 bg-ink-900/40 p-4 max-h-[70vh] overflow-y-auto">
        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500">No incidents yet.</p>
        ) : (
          <ul className="space-y-3">
            {alerts.map((a) => (
              <AlertCard key={a.id} alert={a} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

