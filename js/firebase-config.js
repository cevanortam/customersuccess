// Firebase bootstrap — Customer Success Hub
// Uses the Firebase modular (v10) SDK loaded straight from the CDN so this
// works as a plain static site on GitHub Pages with no build step.

import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  remove,
  push,
  onValue,
  query,
  orderByChild,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDbBWRuhJ-lhPG0hY000Ki1C4211lWpv9Y",
  authDomain: "customer-success-61021.firebaseapp.com",
  databaseURL: "https://customer-success-61021-default-rtdb.firebaseio.com",
  projectId: "customer-success-61021",
  storageBucket: "customer-success-61021.firebasestorage.app",
  messagingSenderId: "112958943446",
  appId: "1:112958943446:web:0e25c61f61628e5b199977",
  measurementId: "G-SBC4ENWF3T",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

export {
  ref, get, set, update, remove, push, onValue, query, orderByChild,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updatePassword,
};

/**
 * Creates a brand-new Firebase Auth user WITHOUT signing the current
 * (admin) session out. This is the standard client-only trick for
 * admin-provisioned accounts on a static site with no Cloud Functions:
 * spin up a second, throwaway Firebase App instance, create the user
 * there, then tear that instance down. The primary app/auth/session
 * (the admin who is doing the creating) is never touched.
 *
 * Returns the new user's uid. Caller is responsible for writing the
 * /users/{uid} profile record using the primary `db`.
 */
export async function createUserWithoutSignIn(email, password) {
  const secondaryApp = initializeApp(firebaseConfig, `secondary-${Date.now()}`);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } finally {
    await deleteApp(secondaryApp);
  }
}
