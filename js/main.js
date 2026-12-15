import { auth } from "./firebase-config.js";
import { state, startListeners, stopListeners, onStateReady, isAdmin } from "./state.js";
import { initAuthWatcher, loginWithEmail, logout, bootstrapFirstAdmin } from "./auth.js";
import { initials, showToast } from "./utils.js";
import { renderDashboard } from "./dashboard-view.js";
import { renderSites } from "./sites-view.js";
import { renderUsers } from "./users-view.js";
import { renderProjectsList, renderNewProjectModal } from "./projects-view.js";
import { renderProjectDetail } from "./project-detail-view.js";

/* ---------------------------------------------------------------
   Icons (inline SVG, currentColor so they inherit nav text color)
   --------------------------------------------------------------- */
const ICONS = {
  dashboard: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="11" width="8" height="10" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>`,
  projects: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>`,
  sites: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/><path d="M9 11h.01M15 11h.01M9 15h.01M15 15h.01"/></svg>`,
  users: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16 14.2c2.6.4 4.5 2.6 4.5 5.8"/></svg>`,
  chevron: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M9 6l6 6-6 6"/></svg>`,
};

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: ICONS.dashboard, route: "dashboard" },
  {
    id: "projects", label: "Projects", icon: ICONS.projects,
    submenu: [
      { id: "projects-all", label: "All Projects", route: "projects" },
      { id: "projects-new", label: "+ New Project", route: "projects/new" },
    ],
  },
  {
    id: "sites", label: "Sites", icon: ICONS.sites, adminOnly: true,
    submenu: [{ id: "sites-all", label: "Manage Sites", route: "sites" }],
  },
  {
    id: "users", label: "Users", icon: ICONS.users, adminOnly: true,
    submenu: [{ id: "users-all", label: "Manage Users", route: "users" }],
  },
];

let openNavId = "dashboard";

/* ---------------------------------------------------------------
   Login screen wiring
   --------------------------------------------------------------- */
const loginForm = document.getElementById("login-form");
const bootstrapForm = document.getElementById("bootstrap-form");
const switchLink = document.getElementById("login-switch-link");

switchLink.addEventListener("click", () => {
  const showingBootstrap = bootstrapForm.style.display !== "none";
  bootstrapForm.style.display = showingBootstrap ? "none" : "block";
  loginForm.style.display = showingBootstrap ? "block" : "none";
  switchLink.textContent = showingBootstrap
    ? "First time setting this up? Create the admin account"
    : "Already have an account? Sign in";
  document.getElementById("login-tag").textContent = showingBootstrap
    ? "Sign in to continue"
    : "One-time setup — creates the first admin account";
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
  const errEl = document.getElementById("login-error");
  errEl.textContent = "";
  try {
    await loginWithEmail(email, password);
  } catch (err) {
    errEl.textContent = friendlyAuthError(err);
  }
});

bootstrapForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("bootstrap-name").value;
  const email = document.getElementById("bootstrap-email").value;
  const password = document.getElementById("bootstrap-password").value;
  const errEl = document.getElementById("bootstrap-error");
  errEl.textContent = "";
  try {
    const profile = await bootstrapFirstAdmin({ name, email, password });
    // The auth-state listener already fired (and found no profile yet)
    // by the time this resolves, so it won't transition us into the app
    // on its own — do it directly with the profile we just created.
    enterApp(profile);
  } catch (err) {
    if (err && err.message === "ALREADY_BOOTSTRAPPED") {
      errEl.textContent = "An admin account already exists — please sign in instead.";
    } else {
      errEl.textContent = friendlyAuthError(err);
    }
  }
});

function friendlyAuthError(err) {
  const code = err && err.code ? err.code : "";
  if (code.includes("wrong-password") || code.includes("invalid-credential")) return "Incorrect email or password.";
  if (code.includes("user-not-found")) return "No account found with that email.";
  if (code.includes("too-many-requests")) return "Too many attempts — please wait a moment and try again.";
  if (code.includes("email-already-in-use")) return "That email is already registered.";
  if (code.includes("weak-password")) return "Password should be at least 6 characters.";
  return (err && err.message) || "Something went wrong — please try again.";
}

/* ---------------------------------------------------------------
   Auth state -> app shell
   --------------------------------------------------------------- */
function enterApp(profile) {
  state.profile = profile;
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app-root").style.display = "flex";
  startListeners(() => { if (state.ready) renderCurrentRoute(); });
  onStateReady(() => {
    renderSidebarUser();
    buildNav();
    renderCurrentRoute();
  });
}

function showLogin() {
  stopListeners();
  document.getElementById("app-root").style.display = "none";
  document.getElementById("login-screen").style.display = "flex";
  document.getElementById("login-email").value = "";
  document.getElementById("login-password").value = "";
}

initAuthWatcher(enterApp, showLogin);

/* ---------------------------------------------------------------
   Sidebar
   --------------------------------------------------------------- */
const sidebar = document.getElementById("sidebar");
const sidebarToggle = document.getElementById("sidebar-toggle");
let pinnedExpanded = false;

sidebarToggle.addEventListener("click", () => {
  pinnedExpanded = !pinnedExpanded;
  sidebar.classList.toggle("expanded", pinnedExpanded);
});
sidebar.addEventListener("mouseenter", () => { if (!pinnedExpanded) sidebar.classList.add("expanded"); });
sidebar.addEventListener("mouseleave", () => { if (!pinnedExpanded) sidebar.classList.remove("expanded"); });

function renderSidebarUser() {
  const p = state.profile;
  document.getElementById("sidebar-avatar").textContent = initials(p.name || p.email);
  document.getElementById("sidebar-user-meta").innerHTML =
    `${escapeName(p.name || p.email)}<small>${p.role === "admin" ? "Administrator" : "Site User"}</small>`;
}
function escapeName(s) { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }

document.getElementById("sidebar-user-btn").addEventListener("click", async () => {
  if (confirm("Sign out of the Customer Success Hub?")) {
    await logout();
  }
});

function buildNav() {
  const navHost = document.getElementById("sidebar-nav");
  const admin = isAdmin();
  navHost.innerHTML = "";
  NAV.filter((item) => !item.adminOnly || admin).forEach((item) => {
    const wrap = document.createElement("div");
    wrap.className = "nav-item";
    wrap.dataset.navId = item.id;

    const head = document.createElement("div");
    head.className = "nav-item-head";
    head.innerHTML = `<span class="nav-icon">${item.icon}</span><span class="nav-label">${item.label}</span>${item.submenu ? `<span class="nav-chevron">${ICONS.chevron}</span>` : ""}`;
    head.addEventListener("click", () => {
      if (item.submenu) {
        const isOpen = wrap.classList.contains("open");
        document.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("open"));
        if (!isOpen) {
          wrap.classList.add("open");
          if (!pinnedExpanded) { pinnedExpanded = true; sidebar.classList.add("expanded"); }
        }
        navigate(item.submenu[0].route);
      } else {
        document.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("open"));
        navigate(item.route);
      }
    });
    wrap.appendChild(head);

    if (item.submenu) {
      const sub = document.createElement("div");
      sub.className = "nav-submenu";
      item.submenu.forEach((s) => {
        const link = document.createElement("div");
        link.className = "nav-sub-link";
        link.dataset.route = s.route;
        link.textContent = s.label;
        link.addEventListener("click", (e) => { e.stopPropagation(); navigate(s.route); });
        sub.appendChild(link);
      });
      wrap.appendChild(sub);
    }
    navHost.appendChild(wrap);
  });
  highlightActiveNav();
}

function highlightActiveNav() {
  const route = currentRoute();
  const top = route.split("/")[0];
  document.querySelectorAll(".nav-item").forEach((el) => {
    const navId = el.dataset.navId;
    const matchesTop = (navId === "dashboard" && top === "dashboard")
      || (navId === "projects" && top === "projects")
      || (navId === "sites" && top === "sites")
      || (navId === "users" && top === "users");
    el.classList.toggle("active", matchesTop);
    if (matchesTop && el.querySelector(".nav-submenu")) el.classList.add("open");
  });
  document.querySelectorAll(".nav-sub-link").forEach((el) => {
    el.classList.toggle("active", el.dataset.route === route);
  });
}

/* ---------------------------------------------------------------
   Router
   --------------------------------------------------------------- */
function currentRoute() {
  const h = window.location.hash.replace(/^#\/?/, "");
  return h || "dashboard";
}
export function navigate(route) {
  window.location.hash = "#/" + route;
}
window.addEventListener("hashchange", () => { if (state.ready) renderCurrentRoute(); });

function renderCurrentRoute() {
  highlightActiveNav();
  const route = currentRoute();
  const main = document.getElementById("main-area");
  const parts = route.split("/");

  if (parts[0] === "dashboard") return renderDashboard(main, navigate);
  if (parts[0] === "sites") {
    if (!isAdmin()) return renderForbidden(main);
    return renderSites(main);
  }
  if (parts[0] === "users") {
    if (!isAdmin()) return renderForbidden(main);
    return renderUsers(main);
  }
  if (parts[0] === "projects" && parts[1] === "new") {
    renderProjectsList(main, navigate);
    renderNewProjectModal(() => navigate("projects"));
    return;
  }
  if (parts[0] === "projects" && parts[1]) {
    return renderProjectDetail(main, parts[1], navigate);
  }
  if (parts[0] === "projects") return renderProjectsList(main, navigate);

  return renderDashboard(main, navigate);
}

function renderForbidden(main) {
  main.innerHTML = `<div class="empty-state glass-panel" style="padding:60px;">
    <div class="es-icon">🔒</div>
    <h2>Admins only</h2>
    <p class="text-muted">You don't have permission to view this section.</p>
  </div>`;
}

window.showToast = showToast;
