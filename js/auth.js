import {
  auth, db, ref, get, set,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged,
  createUserWithoutSignIn,
} from "./firebase-config.js?v=4";
import { state } from "./state.js?v=4";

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
 * marks it admin. We can't check whether /users already exists before
 * signing in — the database rules only allow reading /users once
 * authenticated — so instead we sign in first and then attempt the
 * profile write. The rules themselves only allow that self-write when
 * the /users node is completely empty, so if an admin already exists
 * the write is rejected and we throw ALREADY_BOOTSTRAPPED (and sign
 * back out, since this account has no valid profile).
 */
export async function bootstrapFirstAdmin({ name, email, password }) {
  await createUserWithEmailAndPassword(auth, email.trim(), password);
  const uid = auth.currentUser.uid;
  const profile = {
    name: name.trim(),
    email: email.trim(),
    role: "admin",
    siteId: null,
    createdAt: Date.now(),
  };
  try {
    await set(ref(db, `users/${uid}`), profile);
  } catch (err) {
    await signOut(auth);
    if (err && err.code === "PERMISSION_DENIED") {
      throw new Error("ALREADY_BOOTSTRAPPED");
    }
    throw err;
  }
  // The auth-state listener fires the instant sign-in completes above —
  // before this profile write lands — so it will have already concluded
  // "no profile yet" and shown the login screen again. Writing the
  // profile doesn't retrigger that listener, so the caller is
  // responsible for transitioning into the app itself using the
  // returned profile (see main.js).
  state.profile = profile;
  return profile;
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
