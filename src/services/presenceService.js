import { doc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";

/** Threshold under which a user counts as "online" (ms). */
export const ONLINE_THRESHOLD_MS = 90_000;

/** Push the current user's lastActive timestamp. */
export async function pingPresence(uid) {
  if (!uid) return;
  try {
    await updateDoc(doc(db, "users", uid), { lastActive: serverTimestamp() });
  } catch {
    // ignore — best effort
  }
}

/** Subscribe to one user's lastActive. */
export function listenPresence(uid, cb) {
  if (!uid) return () => {};
  return onSnapshot(doc(db, "users", uid), (snap) => {
    cb(snap.exists() ? snap.data()?.lastActive ?? null : null);
  });
}
