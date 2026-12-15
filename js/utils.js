// Small shared helpers used across views.

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function fmtDate(isoOrDate) {
  if (!isoOrDate) return "—";
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate + "T00:00:00") : isoOrDate;
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function fmtDateTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

export function daysUntil(isoDate) {
  if (!isoDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(isoDate + "T00:00:00");
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / 86400000);
}

export function deadlineBadge(isoDate, isComplete) {
  if (isComplete) return `<span class="badge badge-success">Complete</span>`;
  const d = daysUntil(isoDate);
  if (d === null) return `<span class="badge badge-muted">No date</span>`;
  if (d < 0) return `<span class="badge badge-danger">${Math.abs(d)}d overdue</span>`;
  if (d === 0) return `<span class="badge badge-danger">Due today</span>`;
  if (d <= 7) return `<span class="badge badge-warning">Due in ${d}d</span>`;
  return `<span class="badge badge-muted">Due in ${d}d</span>`;
}

export function progressFillClass(pct) {
  if (pct < 40) return "low";
  if (pct < 80) return "mid";
  return "";
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function showToast(message, type = "ok") {
  let host = document.getElementById("toast-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "toast-host";
    host.className = "toast-host";
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  el.className = `toast ${type === "ok" ? "ok" : "err"}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

export function initials(name) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function sortBy(arr, keyFn) {
  return [...arr].sort((a, b) => {
    const av = keyFn(a), bv = keyFn(b);
    if (av < bv) return -1;
    if (av > bv) return 1;
    return 0;
  });
}
