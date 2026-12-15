import { db, ref, push, set, update, remove } from "./firebase-config.js?v=4";
import { state, isAdmin, canEditSite, siteName } from "./state.js?v=4";
import { escapeHtml, fmtDate, fmtDateTime, deadlineBadge, progressFillClass, showToast, sortBy } from "./utils.js?v=4";
import { openModal, closeModal } from "./modal.js?v=4";
import { renderGanttTab } from "./gantt-view.js?v=4";

let activeTab = "tracker";
let debounceTimers = {};

export function renderProjectDetail(main, projectId, navigate) {
  const project = state.projects[projectId];
  if (!project) {
    main.innerHTML = `<div class="empty-state glass-panel"><div class="es-icon">🔍</div>Project not found.<br/><button class="btn" style="margin-top:14px;" id="back-to-projects">Back to Projects</button></div>`;
    document.getElementById("back-to-projects").addEventListener("click", () => navigate("projects"));
    return;
  }
  const canEdit = canEditSite(project.siteId);
  const admin = isAdmin();

  main.innerHTML = `
    <div class="breadcrumb"><span class="crumb-link" id="crumb-projects">Projects</span> / ${escapeHtml(project.name || "Untitled")}</div>
    <div class="topbar">
      <div>
        <h1>${escapeHtml(project.name || "Untitled Project")}</h1>
        <div class="subtitle">${escapeHtml(siteName(project.siteId))}${project.customer ? " · " + escapeHtml(project.customer) : ""}</div>
      </div>
      <div style="display:flex;gap:10px;align-items:center;">
        <span class="badge ${project.status === "Complete" ? "badge-success" : project.status === "At Risk" ? "badge-danger" : "badge-warning"}">${escapeHtml(project.status || "In Progress")}</span>
        ${canEdit ? `<button class="btn btn-sm btn-ghost" id="edit-project-btn">Edit Project</button>` : ""}
        ${admin ? `<button class="btn btn-sm btn-ghost" id="delete-project-btn" style="color:#ff8a8a;">Delete</button>` : ""}
      </div>
    </div>

    <div class="tabs">
      <div class="tab-btn ${activeTab === "overview" ? "active" : ""}" data-tab="overview">Overview</div>
      <div class="tab-btn ${activeTab === "tracker" ? "active" : ""}" data-tab="tracker">Action Tracker</div>
      <div class="tab-btn ${activeTab === "gantt" ? "active" : ""}" data-tab="gantt">Gantt Chart</div>
    </div>

    <div id="tab-content"></div>
  `;

  document.getElementById("crumb-projects").addEventListener("click", () => navigate("projects"));
  const editBtn = document.getElementById("edit-project-btn");
  if (editBtn) editBtn.addEventListener("click", () => openEditProjectModal(project, projectId));
  const delBtn = document.getElementById("delete-project-btn");
  if (delBtn) delBtn.addEventListener("click", async () => {
    if (!confirm(`Delete "${project.name}"? This removes all of its actions, notes, and milestones permanently.`)) return;
    await remove(ref(db, `projects/${projectId}`));
    navigate("projects");
  });

  main.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.tab;
      renderProjectDetail(main, projectId, navigate);
    });
  });

  const tabContent = document.getElementById("tab-content");
  if (activeTab === "overview") renderOverviewTab(tabContent, project, canEdit);
  else if (activeTab === "tracker") renderTrackerTab(tabContent, project, projectId, canEdit);
  else if (activeTab === "gantt") renderGanttTab(tabContent, project, projectId, canEdit);
}

/* ============================= OVERVIEW ============================= */

function renderOverviewTab(container, project, canEdit) {
  container.innerHTML = `
    <div class="glass-panel" style="padding:24px;max-width:720px;">
      <div class="ac-meta-grid">
        <div><div class="m-label">Site</div><div class="m-value">${escapeHtml(siteName(project.siteId))}</div></div>
        <div><div class="m-label">Customer Contact</div><div class="m-value">${escapeHtml(project.customer || "—")}</div></div>
        <div><div class="m-label">Start Date</div><div class="m-value">${fmtDate(project.startDate)}</div></div>
        <div><div class="m-label">Target End Date</div><div class="m-value">${fmtDate(project.endDate)}</div></div>
        <div><div class="m-label">Status</div><div class="m-value">${escapeHtml(project.status || "In Progress")}</div></div>
        <div><div class="m-label">Created By</div><div class="m-value">${escapeHtml(project.createdBy || "—")}</div></div>
      </div>
      <div class="m-label" style="margin-top:6px;">Description</div>
      <div class="m-value" style="margin-top:4px;line-height:1.6;">${escapeHtml(project.description || "No description yet.")}</div>
    </div>
  `;
}

function openEditProjectModal(project, projectId) {
  const sites = Object.entries(state.sites).map(([id, s]) => ({ id, ...s }));
  const admin = isAdmin();
  const siteOptions = sites
    .filter((s) => admin || s.id === state.profile.siteId)
    .map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === project.siteId ? "selected" : ""}>${escapeHtml(s.customerName)} — ${escapeHtml(s.city)}, ${escapeHtml(s.state)}</option>`).join("");

  openModal(`
    <h2>Edit Project</h2>
    <form id="edit-project-form">
      <div class="field-row"><label class="field-label">Project Name</label><input class="input" id="ep-name" required value="${escapeHtml(project.name || "")}" /></div>
      <div class="field-row two-col">
        <div><label class="field-label">Site</label><select class="input" id="ep-site" ${admin ? "" : "disabled"}>${siteOptions}</select></div>
        <div><label class="field-label">Customer Contact</label><input class="input" id="ep-customer" value="${escapeHtml(project.customer || "")}" /></div>
      </div>
      <div class="field-row two-col">
        <div><label class="field-label">Start Date</label><input class="input" type="date" id="ep-start" value="${project.startDate || ""}" /></div>
        <div><label class="field-label">Target End Date</label><input class="input" type="date" id="ep-end" value="${project.endDate || ""}" /></div>
      </div>
      <div class="field-row"><label class="field-label">Status</label>
        <select class="input" id="ep-status">
          <option value="In Progress" ${project.status === "In Progress" ? "selected" : ""}>In Progress</option>
          <option value="At Risk" ${project.status === "At Risk" ? "selected" : ""}>At Risk</option>
          <option value="Complete" ${project.status === "Complete" ? "selected" : ""}>Complete</option>
        </select>
      </div>
      <div class="field-row"><label class="field-label">Description</label><textarea class="input" id="ep-desc" rows="3">${escapeHtml(project.description || "")}</textarea></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="ep-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Changes</button>
      </div>
    </form>
  `, {
    onMount: () => {
      document.getElementById("ep-cancel").addEventListener("click", closeModal);
      document.getElementById("edit-project-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          name: document.getElementById("ep-name").value.trim(),
          siteId: document.getElementById("ep-site").value,
          customer: document.getElementById("ep-customer").value.trim(),
          startDate: document.getElementById("ep-start").value || null,
          endDate: document.getElementById("ep-end").value || null,
          status: document.getElementById("ep-status").value,
          description: document.getElementById("ep-desc").value.trim(),
        };
        try {
          await update(ref(db, `projects/${projectId}`), payload);
          showToast("Project updated");
          closeModal();
        } catch (err) {
          showToast(err.message || "Couldn't save changes", "err");
        }
      });
    },
  });
}

/* ============================= ACTION TRACKER ============================= */

function renderTrackerTab(container, project, projectId, canEdit) {
  const actions = Object.entries(project.actions || {}).map(([id, a]) => ({ id, ...a }));
  const sorted = sortBy(actions, (a) => a.dueDate || "9999-99-99");

  container.innerHTML = `
    <div class="flex-between" style="margin-bottom:16px;">
      <div class="text-muted" style="font-size:13px;">${sorted.length} action${sorted.length === 1 ? "" : "s"}</div>
      ${canEdit ? `<button class="btn btn-sm btn-primary" id="add-action-btn">+ Add Action</button>` : ""}
    </div>
    <div id="actions-host">
      ${sorted.length === 0
        ? `<div class="empty-state glass-panel"><div class="es-icon">✅</div>No actions logged yet${canEdit ? " — add the first one." : "."}</div>`
        : sorted.map((a) => actionCardHtml(a, canEdit)).join("")}
    </div>
  `;

  const addBtn = document.getElementById("add-action-btn");
  if (addBtn) addBtn.addEventListener("click", () => openActionModal(projectId));

  if (canEdit) {
    container.querySelectorAll("[data-edit-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const a = sorted.find((x) => x.id === btn.dataset.editAction);
        openActionModal(projectId, btn.dataset.editAction, a);
      });
    });

    container.querySelectorAll("[data-pct-slider]").forEach((slider) => {
      slider.addEventListener("input", (e) => {
        const actionId = slider.dataset.pctSlider;
        const label = container.querySelector(`[data-pct-label="${actionId}"]`);
        const fill = container.querySelector(`[data-pct-fill="${actionId}"]`);
        if (label) label.textContent = `${e.target.value}%`;
        if (fill) { fill.style.width = `${e.target.value}%`; fill.className = `progress-fill ${progressFillClass(Number(e.target.value))}`; }
        clearTimeout(debounceTimers[actionId]);
        debounceTimers[actionId] = setTimeout(() => {
          const pct = Number(e.target.value);
          update(ref(db, `projects/${projectId}/actions/${actionId}`), {
            percentComplete: pct,
            status: pct >= 100 ? "Complete" : (project.actions[actionId].status === "Complete" ? "In Progress" : project.actions[actionId].status),
          }).catch((err) => showToast(err.message, "err"));
        }, 450);
      });
    });

    container.querySelectorAll("[data-note-form]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const actionId = form.dataset.noteForm;
        const input = form.querySelector("input");
        const text = input.value.trim();
        if (!text) return;
        const noteRef = push(ref(db, `projects/${projectId}/actions/${actionId}/notes`));
        await set(noteRef, { text, timestamp: Date.now(), author: state.profile.name || state.profile.email });
        input.value = "";
      });
    });

    container.querySelectorAll("[data-delete-action]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!confirm("Delete this action and all of its notes?")) return;
        await remove(ref(db, `projects/${projectId}/actions/${btn.dataset.deleteAction}`));
      });
    });
  }
}

function actionCardHtml(a, canEdit) {
  const pct = a.percentComplete ?? 0;
  const notes = Object.entries(a.notes || {}).map(([id, n]) => ({ id, ...n })).sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0));
  return `<div class="glass-card action-card">
    <div class="ac-head">
      <div>
        <div class="ac-title">${escapeHtml(a.title || "Untitled action")}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-shrink:0;">
        ${deadlineBadge(a.dueDate, a.status === "Complete")}
        ${canEdit ? `<button class="btn btn-sm btn-ghost" data-edit-action="${escapeHtml(a.id)}">Edit</button>
        <button class="btn btn-sm btn-ghost" data-delete-action="${escapeHtml(a.id)}" style="color:#ff8a8a;">✕</button>` : ""}
      </div>
    </div>
    ${a.description ? `<div class="ac-desc">${escapeHtml(a.description)}</div>` : ""}
    <div class="ac-meta-grid">
      <div><div class="m-label">Owner — CEVA</div><div class="m-value">${escapeHtml(a.ownerCeva || "—")}</div></div>
      <div><div class="m-label">Owner — Customer</div><div class="m-value">${escapeHtml(a.ownerCustomer || "—")}</div></div>
      <div><div class="m-label">Due Date</div><div class="m-value">${fmtDate(a.dueDate)}</div></div>
    </div>
    ${canEdit ? `<div class="ac-progress-row">
      <input type="range" min="0" max="100" value="${pct}" data-pct-slider="${escapeHtml(a.id)}" />
      <div class="pct-label" data-pct-label="${escapeHtml(a.id)}">${pct}%</div>
    </div>` : ""}
    <div class="progress-track" style="margin-bottom:16px;">
      <div class="progress-fill ${progressFillClass(pct)}" data-pct-fill="${escapeHtml(a.id)}" style="width:${pct}%"></div>
    </div>
    <div class="notes-box">
      <div class="m-label" style="margin-bottom:8px;">Notes</div>
      <div class="notes-list">
        ${notes.length === 0 ? `<div class="text-muted" style="font-size:12.5px;">No notes yet.</div>` : notes.map(noteHtml).join("")}
      </div>
      ${canEdit ? `<form class="note-add-row" data-note-form="${escapeHtml(a.id)}">
        <input class="input" placeholder="Add a note — logged with your name and the time" />
        <button class="btn btn-sm btn-primary" type="submit">Add</button>
      </form>` : ""}
    </div>
  </div>`;
}

function noteHtml(n) {
  return `<div class="note-entry">
    <div class="note-ts"><span>${escapeHtml(n.author || "Unknown")}</span><span>${fmtDateTime(n.timestamp)}</span></div>
    ${escapeHtml(n.text)}
  </div>`;
}

function openActionModal(projectId, actionId = null, existing = null) {
  openModal(`
    <h2>${existing ? "Edit Action" : "Add Action"}</h2>
    <form id="action-form">
      <div class="field-row"><label class="field-label">Title</label><input class="input" id="a-title" required value="${existing ? escapeHtml(existing.title || "") : ""}" /></div>
      <div class="field-row"><label class="field-label">Description</label><textarea class="input" id="a-desc" rows="3">${existing ? escapeHtml(existing.description || "") : ""}</textarea></div>
      <div class="field-row two-col">
        <div><label class="field-label">Responsible — CEVA</label><input class="input" id="a-owner-ceva" value="${existing ? escapeHtml(existing.ownerCeva || "") : ""}" /></div>
        <div><label class="field-label">Responsible — Customer</label><input class="input" id="a-owner-customer" value="${existing ? escapeHtml(existing.ownerCustomer || "") : ""}" /></div>
      </div>
      <div class="field-row two-col">
        <div><label class="field-label">Due Date</label><input class="input" type="date" id="a-due" value="${existing ? (existing.dueDate || "") : ""}" /></div>
        <div><label class="field-label">Status</label>
          <select class="input" id="a-status">
            <option value="Not Started" ${existing && existing.status === "Not Started" ? "selected" : ""}>Not Started</option>
            <option value="In Progress" ${!existing || existing.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option value="Blocked" ${existing && existing.status === "Blocked" ? "selected" : ""}>Blocked</option>
            <option value="Complete" ${existing && existing.status === "Complete" ? "selected" : ""}>Complete</option>
          </select>
        </div>
      </div>
      <div class="field-row"><label class="field-label">Percent Complete</label><input class="input" type="number" id="a-pct" min="0" max="100" value="${existing ? (existing.percentComplete ?? 0) : 0}" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="a-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? "Save Changes" : "Add Action"}</button>
      </div>
    </form>
  `, {
    onMount: () => {
      document.getElementById("a-cancel").addEventListener("click", closeModal);
      document.getElementById("action-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          title: document.getElementById("a-title").value.trim(),
          description: document.getElementById("a-desc").value.trim(),
          ownerCeva: document.getElementById("a-owner-ceva").value.trim(),
          ownerCustomer: document.getElementById("a-owner-customer").value.trim(),
          dueDate: document.getElementById("a-due").value || null,
          status: document.getElementById("a-status").value,
          percentComplete: Math.max(0, Math.min(100, Number(document.getElementById("a-pct").value) || 0)),
        };
        try {
          if (existing) {
            await update(ref(db, `projects/${projectId}/actions/${actionId}`), payload);
          } else {
            payload.createdAt = Date.now();
            payload.createdBy = state.profile.name || state.profile.email;
            const newRef = push(ref(db, `projects/${projectId}/actions`));
            await set(newRef, payload);
          }
          closeModal();
        } catch (err) {
          showToast(err.message || "Couldn't save the action", "err");
        }
      });
    },
  });
}
