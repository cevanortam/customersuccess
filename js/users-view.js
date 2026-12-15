import { db, ref, update, remove } from "./firebase-config.js?v=4";
import { state, siteName } from "./state.js?v=4";
import { escapeHtml, showToast, sortBy, initials } from "./utils.js?v=4";
import { openModal, closeModal } from "./modal.js?v=4";
import { adminCreateUser } from "./auth.js?v=4";

export function renderUsers(main) {
  const users = Object.entries(state.users).map(([id, u]) => ({ id, ...u }));
  const sorted = sortBy(users, (u) => u.name || u.email || "");

  main.innerHTML = `
    <div class="topbar">
      <div>
        <h1>Users</h1>
        <div class="subtitle">Admins can see every site; site users can only edit their own</div>
      </div>
      <button class="btn btn-primary" id="add-user-btn">+ Add User</button>
    </div>

    <div class="glass-panel" style="padding:4px 0 10px;">
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead><tr><th></th><th>Name</th><th>Email</th><th>Role</th><th>Site</th><th></th></tr></thead>
          <tbody>
            ${sorted.length === 0
              ? `<tr class="empty-row"><td colspan="6">No users yet.</td></tr>`
              : sorted.map(rowHtml).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("add-user-btn").addEventListener("click", () => openUserModal());
  main.querySelectorAll("[data-edit-user]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openUserModal(state.users[btn.dataset.editUser], btn.dataset.editUser);
    });
  });
}

function rowHtml(u) {
  return `<tr>
    <td><div class="avatar" style="width:30px;height:30px;border-radius:50%;background:var(--navy-600);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;border:1px solid var(--glass-border);">${initials(u.name || u.email)}</div></td>
    <td><strong>${escapeHtml(u.name || "—")}</strong></td>
    <td class="text-muted">${escapeHtml(u.email)}</td>
    <td>${u.role === "admin" ? `<span class="badge badge-admin">Admin</span>` : `<span class="badge badge-muted">Site User</span>`}</td>
    <td class="text-muted">${u.role === "admin" ? "All sites" : escapeHtml(siteName(u.siteId))}</td>
    <td><button class="btn btn-sm btn-ghost" data-edit-user="${escapeHtml(u.id)}">Edit</button></td>
  </tr>`;
}

function openUserModal(existing = null, userId = null) {
  const sites = Object.entries(state.sites).map(([id, s]) => ({ id, ...s }));
  const siteOptions = sites.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.customerName)} — ${escapeHtml(s.city)}, ${escapeHtml(s.state)}</option>`).join("");

  openModal(`
    <h2>${existing ? "Edit User" : "Add User"}</h2>
    <form id="user-form">
      <div class="field-row">
        <label class="field-label">Full Name</label>
        <input class="input" id="u-name" required value="${existing ? escapeHtml(existing.name || "") : ""}" />
      </div>
      <div class="field-row">
        <label class="field-label">Email</label>
        <input class="input" id="u-email" type="email" required ${existing ? "disabled" : ""} value="${existing ? escapeHtml(existing.email) : ""}" />
      </div>
      ${existing ? "" : `
      <div class="field-row">
        <label class="field-label">Temporary Password</label>
        <input class="input" id="u-password" type="text" required minlength="6" placeholder="They can change this after signing in" />
      </div>`}
      <div class="field-row">
        <label class="field-label">Role</label>
        <select class="input" id="u-role">
          <option value="site" ${existing && existing.role !== "admin" ? "selected" : ""}>Site User</option>
          <option value="admin" ${existing && existing.role === "admin" ? "selected" : ""}>Admin</option>
        </select>
      </div>
      <div class="field-row" id="u-site-row">
        <label class="field-label">Assigned Site</label>
        <select class="input" id="u-site">${siteOptions || `<option value="">No sites yet — add one first</option>`}</select>
      </div>
      <div class="modal-actions">
        ${existing ? `<button type="button" class="btn btn-ghost" id="user-delete" style="margin-right:auto;color:#ff8a8a;">Remove</button>` : ""}
        <button type="button" class="btn btn-ghost" id="user-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? "Save Changes" : "Create User"}</button>
      </div>
    </form>
  `, {
    onMount: () => {
      const roleSelect = document.getElementById("u-role");
      const siteRow = document.getElementById("u-site-row");
      const toggleSiteRow = () => { siteRow.style.display = roleSelect.value === "admin" ? "none" : "block"; };
      roleSelect.addEventListener("change", toggleSiteRow);
      toggleSiteRow();
      if (existing && existing.siteId) document.getElementById("u-site").value = existing.siteId;

      document.getElementById("user-cancel").addEventListener("click", closeModal);
      const delBtn = document.getElementById("user-delete");
      if (delBtn) {
        delBtn.addEventListener("click", async () => {
          if (!confirm("Remove this user's access? This deletes their profile record (their sign-in will need to be removed separately in the Firebase console).")) return;
          try {
            await remove(ref(db, `users/${userId}`));
            showToast("User removed");
            closeModal();
          } catch (err) {
            showToast(err.message || "Couldn't remove user", "err");
          }
        });
      }

      document.getElementById("user-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("u-name").value.trim();
        const role = document.getElementById("u-role").value;
        const siteId = role === "admin" ? null : document.getElementById("u-site").value;
        try {
          if (existing) {
            await update(ref(db, `users/${userId}`), { name, role, siteId });
            showToast("User updated");
          } else {
            const email = document.getElementById("u-email").value.trim();
            const password = document.getElementById("u-password").value;
            if (role !== "admin" && !siteId) { showToast("Add a site before assigning a site user", "err"); return; }
            await adminCreateUser({ name, email, password, role, siteId });
            showToast("User created");
          }
          closeModal();
        } catch (err) {
          showToast(err.message || "Couldn't save the user", "err");
        }
      });
    },
  });
}
