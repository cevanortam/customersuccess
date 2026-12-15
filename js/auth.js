import {
  auth, db, ref, get, set,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged,
  createUserWithoutSignIn,
} from "./firebase-config.js";
import { state } from "./state.js";

/**
 * Wires up the auth-state listener. Calls onLoggedIn(profile) once a
 * signed-in user's /users/{uid} profile has been loaded, or
 * onLoggedOut() when signed out / no profile exists yet.
 */
export function initAuthWatcher(onLoggedIn, onLoggedOut) {
  onAuthStateChanged(auth, async (fbUser) => {
    state.firebaseUser = fbUser;
    if (!fbUser) {
      state.profile = null;
      onLoggedOut();
      return;
    }
    try {
      const snap = await get(ref(db, `users/${fbUser.uid}`));
      if (!snap.exists()) {
        // Authenticated with Firebase but no profile record — this
        // account was never provisioned by an admin (or bootstrap
        // didn't finish). Treat as logged out of the app.
        state.profile = null;
        onLoggedOut("no-profile");
        return;
      }
      state.profile = snap.val();
      onLoggedIn(state.profile);
    } catch (err) {
      console.error("Failed loading user profile", err);
      state.profile = null;
      onLoggedOut("error");
    }
  });
}

export async function loginWithEmail(email, password) {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function logout() {
  await signOut(auth);
}

/**
 * First-time setup: creates the very first account in the system and
 * marks it admin. The database rules only allow this self-write when
 * the /users node is completely empty, so it will cleanly fail (and
 * this function throws) if an admin has already been set up.
 */
export async function bootstrapFirstAdmin({ name, email, password }) {
  const existing = await get(ref(db, "users"));
  if (existing.exists()) {
    throw new Error("ALREADY_BOOTSTRAPPED");
  }
  await createUserWithEmailAndPassword(auth, email.trim(), password);
  const uid = auth.currentUser.uid;
  await set(ref(db, `users/${uid}`), {
    name: name.trim(),
    email: email.trim(),
    role: "admin",
    siteId: null,
    createdAt: Date.now(),
  });
}

/**
 * Admin action: provisions a brand-new login for a teammate or
 * customer-success contact without disturbing the admin's own
 * session, then writes their profile record.
 */
export async function adminCreateUser({ name, email, password, role, siteId }) {
  const newUid = await createUserWithoutSignIn(email.trim(), password);
  await set(ref(db, `users/${newUid}`), {
    name: name.trim(),
    email: email.trim(),
    role,
    siteId: role === "admin" ? null : siteId,
    createdAt: Date.now(),
  });
  return newUid;
}
