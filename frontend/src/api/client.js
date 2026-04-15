/**
 * REST client — uses Vite proxy `/api` → FastAPI.
 */

const API = "/api";

function authHeader(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function login(username, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Login failed");
  }
  return res.json();
}

export async function fetchMe(token) {
  const res = await fetch(`${API}/auth/me`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Session expired");
  return res.json();
}

export async function registerUser(token, { username, password, role }) {
  const res = await fetch(`${API}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ username, password, role }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Register failed");
  }
  return res.json();
}

export async function fetchAlerts(token, limit = 100) {
  const res = await fetch(`${API}/alerts?limit=${limit}`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Failed to load alerts");
  return res.json();
}

export async function fetchEvents(token, limit = 200) {
  const res = await fetch(`${API}/events?limit=${limit}`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Failed to load events");
  return res.json();
}

export async function fetchRiskSummary(token) {
  const res = await fetch(`${API}/risk/summary`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Failed to load risk");
  return res.json();
}

export async function fetchHeatmap(token) {
  const res = await fetch(`${API}/risk/heatmap`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Failed to load heatmap");
  return res.json();
}

export async function videoStatus(token) {
  const res = await fetch(`${API}/video/status`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Video status failed");
  return res.json();
}

export async function videoStart(token) {
  const res = await fetch(`${API}/video/start`, { method: "POST", headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Start failed");
  return res.json();
}

export async function videoStartFile(token, path) {
  const res = await fetch(`${API}/video/start-file`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ path }),
  });
  if (!res.ok) throw new Error("Start file source failed");
  return res.json();
}

export async function videoStartRtsp(token, url) {
  const res = await fetch(`${API}/video/start-rtsp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error("Start RTSP source failed");
  return res.json();
}

export async function videoStop(token) {
  const res = await fetch(`${API}/video/stop`, { method: "POST", headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Stop failed");
  return res.json();
}

export async function fetchMetrics(token) {
  const res = await fetch(`${API}/metrics`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Failed to load metrics");
  return res.json();
}

export async function fetchPrivacy(token) {
  const res = await fetch(`${API}/settings/privacy`, { headers: { ...authHeader(token) } });
  if (!res.ok) throw new Error("Failed to load privacy settings");
  return res.json();
}

export async function setPrivacy(token, enabled) {
  const res = await fetch(`${API}/settings/privacy`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ enabled: !!enabled }),
  });
  if (!res.ok) throw new Error("Failed to update privacy setting");
  return res.json();
}

/** Build WebSocket URL through Vite proxy */
export function streamWebSocketUrl(token) {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/stream?token=${encodeURIComponent(token)}`;
}
