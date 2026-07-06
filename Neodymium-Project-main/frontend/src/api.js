// Small fetch helpers for the Django JSON API.
// In dev, Vite proxies /api to http://127.0.0.1:8000 (see vite.config.js).
// With VITE_DEMO=1 (the GitHub Pages build) requests are answered
// client-side from a data snapshot instead — see demoApi.js.

export const DEMO_MODE = import.meta.env.VITE_DEMO === "1";

async function demo(method, path, body) {
  const { handleDemoRequest } = await import("./demoApi");
  return handleDemoRequest(method, path, body);
}

async function handle(response) {
  let data = {};
  try {
    data = await response.json();
  } catch {
    /* non-JSON error page */
  }
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function apiGet(path) {
  if (DEMO_MODE) return demo("GET", path);
  return fetch(path).then(handle);
}

export function apiPost(path, body) {
  if (DEMO_MODE) return demo("POST", path, body);
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(handle);
}

// "2026-01-04" − "2026-01-01" → 3 (positive = first date is later)
export function daysBetween(laterIso, earlierIso) {
  return Math.round(
    (Date.parse(laterIso) - Date.parse(earlierIso)) / 86_400_000
  );
}

export const money = (n) =>
  (n ?? 0).toLocaleString("en-US", { style: "currency", currency: "USD" });

export const compact = (n) =>
  n >= 10_000
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)
    : n.toLocaleString("en-US");
