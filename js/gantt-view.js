import { db, ref, push, set, update, remove } from "./firebase-config.js";
import { escapeHtml, showToast, sortBy } from "./utils.js";
import { openModal, closeModal } from "./modal.js";

let ganttInstance = null;

export function renderGanttTab(container, project, projectId, canEdit) {
  const milestones = Object.entries(project.milestones || {}).map(([id, m]) => ({ id, ...m }));
  const sorted = sortBy(milestones, (m) => m.start || "");

  container.innerHTML = `
    <div class="flex-between" style="margin-bottom:16px;">
      <div class="text-muted" style="font-size:13px;">${sorted.length} milestone${sorted.length === 1 ? "" : "s"}</div>
      ${canEdit ? `<button class="btn btn-sm btn-primary" id="gantt-add-btn">+ Add Milestone</button>` : ""}
    </div>
    <div class="glass-panel gantt-wrap" id="gantt-host">
      ${sorted.length === 0 ? `<div class="empty-state"><div class="es-icon">📅</div>No milestones yet${canEdit ? " — add one to start the timeline." : "."}</div>` : `<svg id="gantt-svg"></svg>`}
    </div>
    ${canEdit && sorted.length ? `<div class="glass-panel" style="margin-top:18px;padding:4px 0;">
      <table class="data-table"><thead><tr><th>Milestone</th><th>Start</th><th>End</th><th>Progress</th><th></th></tr></thead>
      <tbody>${sorted.map((m) => `<tr>
        <td>${escapeHtml(m.name)}</td><td>${m.start}</td><td>${m.end}</td><td>${m.progress || 0}%</td>
        <td><button class="btn btn-sm btn-ghost" data-edit-m="${escapeHtml(m.id)}">Edit</button></td>
      </tr>`).join("")}</tbody></table>
    </div>` : ""}
  `;

  if (sorted.length > 0) {
    const tasks = sorted.map((m) => ({
      id: m.id,
      name: m.name,
      start: m.start,
      end: m.end,
      progress: m.progress || 0,
      dependencies: m.dependencies || "",
    }));
    try {
      // eslint-disable-next-line no-undef
      ganttInstance = new Gantt("#gantt-svg", tasks, {
        view_mode: "Week",
        date_format: "YYYY-MM-DD",
        custom_popup_html: (task) => `<div style="background:#0a2340;border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:10px 14px;color:#fff;font-family:Barlow,sans-serif;">
          <strong>${escapeHtml(task.name)}</strong><br/>
          <span style="font-size:12px;opacity:.8;">${task._start.toDateString()} → ${task._end.toDateString()}</span><br/>
          <span style="font-size:12px;opacity:.8;">${task.progress}% complete</span>
        </div>`,
        on_click: (task) => { if (canEdit) openMilestoneModal(projectId, task.id, sorted.find((m) => m.id === task.id)); },
        on_date_change: canEdit ? (task, start, end) => {
          update(ref(db, `projects/${projectId}/milestones/${task.id}`), {
            start: fmtGanttDate(start), end: fmtGanttDate(end),
          }).catch((e) => showToast(e.message, "err"));
        } : undefined,
        on_progress_change: canEdit ? (task, progress) => {
          update(ref(db, `projects/${projectId}/milestones/${task.id}`), { progress }).catch((e) => showToast(e.message, "err"));
        } : undefined,
      });
    } catch (err) {
      container.querySelector("#gantt-host").innerHTML = `<div class="empty-state">Couldn't render the Gantt chart (${escapeHtml(err.message)}).</div>`;
    }
  }

  const addBtn = document.getElementById("gantt-add-btn");
  if (addBtn) addBtn.addEventListener("click", () => openMilestoneModal(projectId));
  container.querySelectorAll("[data-edit-m]").forEach((btn) => {
    btn.addEventListener("click", () => openMilestoneModal(projectId, btn.dataset.editM, sorted.find((m) => m.id === btn.dataset.editM)));
  });
}

function fmtGanttDate(d) {
  return d.toISOString().slice(0, 10);
}

function openMilestoneModal(projectId, milestoneId = null, existing = null) {
  openModal(`
    <h2>${existing ? "Edit Milestone" : "Add Milestone"}</h2>
    <form id="milestone-form">
      <div class="field-row">
        <label class="field-label">Milestone Name</label>
        <input class="input" id="m-name" required value="${existing ? escapeHtml(existing.name) : ""}" />
      </div>
      <div class="field-row two-col">
        <div><label class="field-label">Start Date</label><input class="input" type="date" id="m-start" required value="${existing ? existing.start : ""}" /></div>
        <div><label class="field-label">End Date</label><input class="input" type="date" id="m-end" required value="${existing ? existing.end : ""}" /></div>
      </div>
      <div class="field-row">
        <label class="field-label">Progress (%)</label>
        <input class="input" type="number" id="m-progress" min="0" max="100" value="${existing ? (existing.progress || 0) : 0}" />
      </div>
      <div class="modal-actions">
        ${existing ? `<button type="button" class="btn btn-ghost" id="m-delete" style="margin-right:auto;color:#ff8a8a;">Delete</button>` : ""}
        <button type="button" class="btn btn-ghost" id="m-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? "Save" : "Add"}</button>
      </div>
    </form>
  `, {
    onMount: () => {
      document.getElementById("m-cancel").addEventListener("click", closeModal);
      const delBtn = document.getElementById("m-delete");
      if (delBtn) delBtn.addEventListener("click", async () => {
        if (!confirm("Delete this milestone?")) return;
        await remove(ref(db, `projects/${projectId}/milestones/${milestoneId}`));
        closeModal();
      });
      document.getElementById("milestone-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const start = document.getElementById("m-start").value;
        const end = document.getElementById("m-end").value;
        if (end < start) { showToast("End date can't be before the start date", "err"); return; }
        const payload = {
          name: document.getElementById("m-name").value.trim(),
          start, end,
          progress: Math.max(0, Math.min(100, Number(document.getElementById("m-progress").value) || 0)),
        };
        try {
          if (existing) {
            await update(ref(db, `projects/${projectId}/milestones/${milestoneId}`), payload);
          } else {
            const newRef = push(ref(db, `projects/${projectId}/milestones`));
            await set(newRef, payload);
          }
          closeModal();
        } catch (err) {
          showToast(err.message || "Couldn't save the milestone", "err");
        }
      });
    },
  });
}
