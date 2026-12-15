import { db, ref, push, set } from "./firebase-config.js?v=4";
import { state, isAdmin, siteName, allProjectsList } from "./state.js?v=4";
import { escapeHtml, fmtDate, showToast, sortBy } from "./utils.js?v=4";
import { openModal, closeModal } from "./modal.js?v=4";

export function renderProjectsList(main, navigate) {
  const projects = sortBy(allProjectsList(), (p) => p.name || "");

  main.innerHTML = `
    <div class="topbar">
      <div>
        <h1>Projects</h1>
        <div class="subtitle">Every project across the network</div>
      </div>
      <button class="btn btn-primary" id="projects-new-btn">+ New Project</button>
    </div>

    <div class="grid-cards">
      ${projects.length === 0
        ? `<div class="empty-state glass-panel" style="grid-column:1/-1;"><div class="es-icon">📁</div>No projects yet.</div>`
        : projects.map(cardHtml).join("")}
    </div>
  `;

  document.getElementById("projects-new-btn").addEventListener("click", () => navigate("projects/new"));
  main.querySelectorAll("[data-card-project]").forEach((card) => {
    card.addEventListener("click", () => navigate(`projects/${card.dataset.cardProject}`));
  });
}

function cardHtml(p) {
  const actions = Object.values(p.actions || {});
  const open = actions.filter((a) => a.status !== "Complete").length;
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

export function renderNewProjectModal(onDone) {
  const admin = isAdmin();
  const mySiteId = state.profile.siteId;
  const sites = Object.entries(state.sites).map(([id, s]) => ({ id, ...s }));
  const selectable = admin ? sites : sites.filter((s) => s.id === mySiteId);
  const siteOptions = selectable.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.customerName)} — ${escapeHtml(s.city)}, ${escapeHtml(s.state)}</option>`).join("");

  if (selectable.length === 0) {
    openModal(`
      <h2>New Project</h2>
      <p class="text-muted">There are no sites available to create a project for yet. ${admin ? "Add a site first." : "Ask an admin to assign you to a site."}</p>
      <div class="modal-actions"><button class="btn btn-primary" id="np-close">Close</button></div>
    `, { onMount: () => document.getElementById("np-close").addEventListener("click", () => { closeModal(); onDone(); }) });
    return;
  }

  openModal(`
    <h2>New Project</h2>
    <form id="project-form">
      <div class="field-row">
        <label class="field-label">Project Name</label>
        <input class="input" id="p-name" required />
      </div>
      <div class="field-row two-col">
        <div>
          <label class="field-label">Site</label>
          <select class="input" id="p-site">${siteOptions}</select>
        </div>
        <div>
          <label class="field-label">Customer Contact</label>
          <input class="input" id="p-customer" placeholder="Optional" />
        </div>
      </div>
      <div class="field-row two-col">
        <div>
          <label class="field-label">Start Date</label>
          <input class="input" type="date" id="p-start" />
        </div>
        <div>
          <label class="field-label">Target End Date</label>
          <input class="input" type="date" id="p-end" />
        </div>
      </div>
      <div class="field-row">
        <label class="field-label">Status</label>
        <select class="input" id="p-status">
          <option value="In Progress">In Progress</option>
          <option value="At Risk">At Risk</option>
          <option value="Complete">Complete</option>
        </select>
      </div>
      <div class="field-row">
        <label class="field-label">Description</label>
        <textarea class="input" id="p-desc" rows="3" placeholder="What is this project about?"></textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="project-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Project</button>
      </div>
    </form>
  `, {
    onMount: () => {
      document.getElementById("project-cancel").addEventListener("click", () => { closeModal(); onDone(); });
      document.getElementById("project-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          name: document.getElementById("p-name").value.trim(),
          siteId: document.getElementById("p-site").value,
          customer: document.getElementById("p-customer").value.trim(),
          startDate: document.getElementById("p-start").value || null,
          endDate: document.getElementById("p-end").value || null,
          status: document.getElementById("p-status").value,
          description: document.getElementById("p-desc").value.trim(),
          createdAt: Date.now(),
          createdBy: state.profile.name || state.profile.email,
        };
        try {
          const newRef = push(ref(db, "projects"));
          await set(newRef, payload);
          showToast("Project created");
          closeModal();
          onDone();
        } catch (err) {
          showToast(err.message || "Couldn't create the project", "err");
        }
      });
    },
  });
}
