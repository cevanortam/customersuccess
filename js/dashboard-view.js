import { state, allActionsFlat, allProjectsList, siteName } from "./state.js?v=4";
import { escapeHtml, fmtDate, daysUntil, deadlineBadge, sortBy } from "./utils.js?v=4";

const HORIZON_DAYS = 10; // "nearing a deadline" window shown on the dashboard

export function renderDashboard(main, navigate) {
  const projects = allProjectsList();
  const actions = allActionsFlat().filter((a) => a.status !== "Complete" && (a.percentComplete ?? 0) < 100);

  const upcoming = actions
    .filter((a) => a.dueDate && daysUntil(a.dueDate) !== null && daysUntil(a.dueDate) <= HORIZON_DAYS)
    .sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate));

  const overdueCount = upcoming.filter((a) => daysUntil(a.dueDate) < 0).length;
  const dueSoonCount = upcoming.filter((a) => daysUntil(a.dueDate) >= 0).length;
  const siteCount = Object.keys(state.sites).length;
  const openActionsCount = actions.length;

  main.innerHTML = `
    <div class="topbar">
      <div>
        <h1>Customer Success Overview</h1>
        <div class="subtitle">Live status across every site</div>
      </div>
      <button class="btn btn-primary" id="dash-new-project">+ New Project</button>
    </div>

    <div class="kpi-grid">
      <div class="glass-card kpi-card">
        <div class="kpi-label">Sites</div>
        <div class="kpi-value">${siteCount}</div>
        <div class="kpi-sub">Across the network</div>
      </div>
      <div class="glass-card kpi-card">
        <div class="kpi-label">Active Projects</div>
        <div class="kpi-value">${projects.filter(p => p.status !== "Complete").length}</div>
        <div class="kpi-sub">${projects.length} total</div>
      </div>
      <div class="glass-card kpi-card">
        <div class="kpi-label">Open Actions</div>
        <div class="kpi-value">${openActionsCount}</div>
        <div class="kpi-sub">Not yet complete</div>
      </div>
      <div class="glass-card kpi-card" style="${overdueCount ? "box-shadow:0 0 0 1px rgba(239,90,90,0.5), 0 6px 20px rgba(0,8,20,0.35);" : ""}">
        <div class="kpi-label">Overdue</div>
        <div class="kpi-value" style="${overdueCount ? "color:#ff8a8a;" : ""}">${overdueCount}</div>
        <div class="kpi-sub">${dueSoonCount} more due within ${HORIZON_DAYS}d</div>
      </div>
    </div>

    <div class="glass-panel" style="padding:4px 0 10px;">
      <div class="section-title" style="padding:18px 22px 0;">
        Actions Nearing a Deadline
        <span class="text-muted" style="font-size:13px;font-weight:500;">next ${HORIZON_DAYS} days, or overdue</span>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead><tr>
            <th>Action</th><th>Project</th><th>Site</th><th>Owner (CEVA)</th><th>Owner (Customer)</th><th>Progress</th><th>Deadline</th>
          </tr></thead>
          <tbody>
            ${upcoming.length === 0
              ? `<tr class="empty-row"><td colspan="7">Nothing nearing a deadline — nice work.</td></tr>`
              : upcoming.map(rowHtml).join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="section-title" style="margin-top:30px;">All Projects</div>
    <div class="grid-cards">
      ${projects.length === 0
        ? `<div class="empty-state glass-panel" style="grid-column:1/-1;"><div class="es-icon">📁</div>No projects yet. Create the first one to get started.</div>`
        : sortBy(projects, p => p.name || "").map(projectCardHtml).join("")}
    </div>
  `;

  main.querySelectorAll("tr[data-project]").forEach((tr) => {
    tr.addEventListener("click", () => navigate(`projects/${tr.dataset.project}`));
  });
  main.querySelectorAll("[data-card-project]").forEach((card) => {
    card.addEventListener("click", () => navigate(`projects/${card.dataset.cardProject}`));
  });
  const newBtn = document.getElementById("dash-new-project");
  if (newBtn) newBtn.addEventListener("click", () => navigate("projects/new"));
}

function rowHtml(a) {
  const pct = a.percentComplete ?? 0;
  return `<tr class="row-link" data-project="${a.projectId}">
    <td><strong>${escapeHtml(a.title || "Untitled action")}</strong></td>
    <td>${escapeHtml(a.projectName || "—")}</td>
    <td>${escapeHtml(siteName(a.siteId))}</td>
    <td>${escapeHtml(a.ownerCeva || "—")}</td>
    <td>${escapeHtml(a.ownerCustomer || "—")}</td>
    <td style="min-width:120px;">${pct}%</td>
    <td>${deadlineBadge(a.dueDate, false)}</td>
  </tr>`;
}

function projectCardHtml(p) {
  const actions = Object.values(p.actions || {});
  const open = actions.filter(a => a.status !== "Complete").length;
  const statusBadge = p.status === "Complete" ? "badge-success" : p.status === "At Risk" ? "badge-danger" : "badge-warning";
  return `<div class="glass-card project-card" data-card-project="${escapeHtml(p.id)}">
    <div class="pc-top">
      <h3>${escapeHtml(p.name || "Untitled project")}</h3>
      <span class="badge ${statusBadge}">${escapeHtml(p.status || "In Progress")}</span>
    </div>
    <div class="pc-meta">${escapeHtml(siteName(p.siteId))}</div>
    <div class="pc-meta">${escapeHtml(p.customer || "")}</div>
    <div class="flex-between" style="margin-top:4px;">
      <span class="text-muted" style="font-size:12.5px;">${open} open action${open === 1 ? "" : "s"}</span>
      <span class="text-muted" style="font-size:12.5px;">${p.endDate ? "Target " + fmtDate(p.endDate) : ""}</span>
    </div>
  </div>`;
}
