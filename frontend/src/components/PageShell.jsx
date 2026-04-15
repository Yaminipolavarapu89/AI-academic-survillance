import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const navItems = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/alerts", label: "Alerts" },
  { to: "/analytics", label: "Analytics" },
  { to: "/performance", label: "Performance" },
  { to: "/settings", label: "Settings" },
];

export default function PageShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-ink-950 text-slate-100">
      <div className="flex">
        <aside className="w-64 shrink-0 border-r border-slate-800 bg-ink-900/60">
          <div className="p-4 border-b border-slate-800">
            <h1 className="text-base font-semibold text-white">Academic Surveillance</h1>
            <p className="text-xs text-slate-400 mt-1">
              {user?.username} ({user?.role})
            </p>
          </div>
          <nav className="p-3 space-y-1">
            {navItems.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                className={({ isActive }) =>
                  `block px-3 py-2 rounded-lg text-sm border transition-colors ${
                    isActive
                      ? "border-accent/70 bg-sky-900/30 text-white"
                      : "border-transparent text-slate-300 hover:border-slate-700 hover:bg-slate-800/30"
                  }`
                }
              >
                {it.label}
              </NavLink>
            ))}
          </nav>
          <div className="p-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/");
              }}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            >
              Log out
            </button>
          </div>
        </aside>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

