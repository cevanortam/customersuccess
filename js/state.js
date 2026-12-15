// Central in-memory store. Firebase listeners keep this updated live;
// views re-render from here rather than each wiring their own listener.

import { db, ref, onValue } from "./firebase-config.js?v=4";

export const state = {
  firebaseUser: null,   // raw Firebase Auth user object
  profile: null,         // { role: 'admin'|'site', siteId, name, email } from /users/{uid}
  sites: {},             // siteId -> { customerName, city, state, address, createdAt }
  projects: {},          // projectId -> { name, siteId, customer, owner, status, startDate, endDate, description, actions:{}, milestones:{} }
  users: {},             // uid -> { email, name, role, siteId }
  ready: false,          // true once the core listeners have delivered first snapshot
  listeners: [],
};

let onReadyCallbacks = [];
let readyFlags = { sites: false, projects: false, users: false };

function checkReady() {
  if (readyFlags.sites && readyFlags.projects && readyFlags.users && !state.ready) {
    state.ready = true;
    onReadyCallbacks.forEach((cb) => cb());
    onReadyCallbacks = [];
  }
}

export function onStateReady(cb) {
  if (state.ready) cb();
  else onReadyCallbacks.push(cb);
}

export function startListeners(onChange) {
  stopListeners();
  const sitesRef = ref(db, "sites");
  const projectsRef = ref(db, "projects");
  const usersRef = ref(db, "users");

  const u1 = onValue(sitesRef, (snap) => {
    state.sites = snap.val() || {};
    readyFlags.sites = true;
    checkReady();
    onChange();
  });
  const u2 = onValue(projectsRef, (snap) => {
    state.projects = snap.val() || {};
    readyFlags.projects = true;
    checkReady();
    onChange();
  });
  const u3 = onValue(usersRef, (snap) => {
    state.users = snap.val() || {};
    readyFlags.users = true;
    checkReady();
    onChange();
  });
  state.listeners = [u1, u2, u3];
}

export function stopListeners() {
  state.listeners.forEach((unsub) => { try { unsub(); } catch (e) {} });
  state.listeners = [];
  state.sites = {};
  state.projects = {};
  state.users = {};
  state.ready = false;
  readyFlags = { sites: false, projects: false, users: false };
}

export function isAdmin() {
  return state.profile && state.profile.role === "admin";
}

export function canEditSite(siteId) {
  if (!state.profile) return false;
  if (state.profile.role === "admin") return true;
  return state.profile.siteId === siteId;
}

export function siteName(siteId) {
  const s = state.sites[siteId];
  if (!s) return "Unknown site";
  return `${s.customerName} — ${s.city}, ${s.state}`;
}

export function allProjectsList() {
  return Object.entries(state.projects).map(([id, p]) => ({ id, ...p }));
}

export function allActionsFlat() {
  const out = [];
  for (const [pid, p] of Object.entries(state.projects)) {
    const actions = p.actions || {};
    for (const [aid, a] of Object.entries(actions)) {
      out.push({ id: aid, projectId: pid, projectName: p.name, siteId: p.siteId, ...a });
    }
  }
  return out;
}
