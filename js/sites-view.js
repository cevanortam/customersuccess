import { db, ref, push, set, update } from "./firebase-config.js?v=4";
import { state } from "./state.js?v=4";
import { escapeHtml, fmtDate, showToast, sortBy } from "./utils.js?v=4";
import { openModal, closeModal } from "./modal.js?v=4";

export function renderSites(main) {
  const sites = Object.entries(state.sites).map(([id, s]) => ({ id, ...s }));
  const sorted = sortBy(sites, (s) => s.customerName || "");

  main.innerHTML = `
    <div class="topbar">
      <div>
        <h1>Sites</h1>
        <div class="subtitle">Every site in the network — add new ones as the program grows</div>
      </div>
      <button class="btn btn-primary" id="add-site-btn">+ Add Site</button>
    </div>

    <div class="glass-panel" style="padding:4px 0 10px;">
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead><tr><th>Primary Customer</th><th>City, State</th><th>Address</th><th>Added</th><th></th></tr></thead>
          <tbody>
            ${sorted.length === 0
              ? `<tr class="empty-row"><td colspan="5">No sites yet. Add the first one to get started.</td></tr>`
              : sorted.map(rowHtml).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("add-site-btn").addEventListener("click", () => openSiteModal());
  main.querySelectorAll("[data-edit-site]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openSiteModal(state.sites[btn.dataset.editSite], btn.dataset.editSite);
    });
  });
}

function rowHtml(s) {
  return `<tr>
    <td><strong>${escapeHtml(s.customerName)}</strong></td>
    <td>${escapeHtml(s.city)}, ${escapeHtml(s.state)}</td>
    <td class="text-muted">${escapeHtml(s.address || "—")}</td>
    <td class="text-muted">${s.createdAt ? fmtDate(new Date(s.createdAt).toISOString().slice(0, 10)) : "—"}</td>
    <td><button class="btn btn-sm btn-ghost" data-edit-site="${escapeHtml(s.id)}">Edit</button></td>
  </tr>`;
}

function openSiteModal(existing = null, siteId = null) {
  openModal(`
    <h2>${existing ? "Edit Site" : "Add Site"}</h2>
    <form id="site-form">
      <div class="field-row">
        <label class="field-label">Primary Customer Name</label>
        <input class="input" id="s-customer" required value="${existing ? escapeHtml(existing.customerName) : ""}" />
      </div>
      <div class="field-row two-col">
        <div>
          <label class="field-label">City</label>
          <input class="input" id="s-city" required value="${existing ? escapeHtml(existing.city) : ""}" />
        </div>
        <div>
          <label class="field-label">State</label>
          <input class="input" id="s-state" required maxlength="2" style="text-transform:uppercase;" value="${existing ? escapeHtml(existing.state) : ""}" />
        </div>
      </div>
      <div class="field-row">
        <label class="field-label">Full Address</label>
        <textarea class="input" id="s-address" rows="2" placeholder="Street, suite, zip">${existing ? escapeHtml(existing.address || "") : ""}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="site-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? "Save Changes" : "Add Site"}</button>
      </div>
    </form>
  `, {
    onMount: () => {
      document.getElementById("site-cancel").addEventListener("click", closeModal);
      document.getElementById("site-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          customerName: document.getElementById("s-customer").value.trim(),
          city: document.getElementById("s-city").value.trim(),
          state: document.getElementById("s-state").value.trim().toUpperCase(),
          address: document.getElementById("s-address").value.trim(),
        };
        try {
          if (existing) {
            await update(ref(db, `sites/${siteId}`), payload);
            showToast("Site updated");
          } else {
            payload.createdAt = Date.now();
            const newRef = push(ref(db, "sites"));
            await set(newRef, payload);
            showToast("Site added");
          }
          closeModal();
        } catch (err) {
          showToast(err.message || "Couldn't save the site", "err");
        }
      });
    },
  });
}
