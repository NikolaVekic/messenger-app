import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import {
  ensureLocalKeyPair,
  importPrivateKey,
  loadPrivateKey,
  privateKeyMatchesPublicKey,
} from "../lib/crypto";
import {
  buildRecoveryBundle,
  unwrapPrivateKeyFromBundle,
} from "../lib/recovery";

const LS_PRIV = (uid) => `mko:pk:${uid}`;

// ---------- public user docs (users/{uid}) ----------
//   FIELDS: uid, displayName, photoURL, publicKey, lastActive
//   Readable by any signed-in user (needed for friend search + key fetch).

/**
 * Live prefix search on display name. Case-insensitive — relies on a
 * `displayNameLower` field maintained on every user doc.
 *
 * Firestore prefix trick: `>= prefix` AND `< prefix + ` matches
 * every string starting with `prefix`. `` is a very high Unicode
 * code point so it acts as a "go to the end of any string" sentinel.
 */
export async function searchUsersByName(name, { limit: cap = 12 } = {}) {
  const trimmed = name.trim().toLowerCase();
  if (!trimmed) return [];
  const q = query(
    collection(db, "users"),
    where("displayNameLower", ">=", trimmed),
    where("displayNameLower", "<", trimmed + ""),
  );
  const snap = await getDocs(q);
  return snap.docs.slice(0, cap).map((d) => d.data());
}

export async function getUserById(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

export async function ensureUserDoc(user, extras = {}) {
  if (!user?.uid) return;
  const publicRef = doc(db, "users", user.uid);
  const publicSnap = await getDoc(publicRef);
  if (!publicSnap.exists()) {
    const displayName = user.displayName ?? "";
    await setDoc(publicRef, {
      uid: user.uid,
      displayName,
      displayNameLower: displayName.toLowerCase(),
      photoURL: user.photoURL ?? "",
      ...extras,
    });
  }
  // Ensure the private settings doc exists too. Email lives there.
  const privateRef = doc(db, "userSettings", user.uid);
  const privateSnap = await getDoc(privateRef);
  if (!privateSnap.exists()) {
    await setDoc(privateRef, {
      email: user.email ?? "",
    });
  }
}

/**
 * Update the user's avatar everywhere:
 *   - users/{uid}.photoURL
 *   - memberInfo.{uid}.photoURL on every chat they're in
 */
export async function updateUserPhoto(user, photoURL) {
  if (!user?.uid) return;
  await updateDoc(doc(db, "users", user.uid), { photoURL });

  const chatsSnap = await getDocs(
    query(collection(db, "chats"), where("members", "array-contains", user.uid)),
  );
  await Promise.all(
    chatsSnap.docs.map((d) =>
      updateDoc(d.ref, { [`memberInfo.${user.uid}.photoURL`]: photoURL }),
    ),
  );
}

// ---------- private settings (userSettings/{uid}) ----------
//   FIELDS: email, recoveryBundle, chatPrefs
//   Readable + writable only by the owner.

export async function getUserSettings(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, "userSettings", uid));
  return snap.exists() ? snap.data() : null;
}

// ---------- encryption key bootstrap ----------

/**
 * Figure out where the user is in the key lifecycle. Returns:
 *   "ready" / "needs-recovery" / "needs-decision".
 * Truly first-time → keypair generated + public key published.
 */
export async function bootstrapKeyState(user) {
  if (!user?.uid) return { status: "noauth" };

  const localPriv = await loadPrivateKey(user.uid);
  const profile = await getUserById(user.uid);
  if (localPriv) {
    if (!profile?.publicKey) return { status: "ready" };
    const keyMatches = await privateKeyMatchesPublicKey(
      localPriv,
      profile.publicKey,
    );
    if (keyMatches) return { status: "ready" };
    localStorage.removeItem(LS_PRIV(user.uid));
  }

  if (!profile?.publicKey) {
    const { publicKeyB64 } = await ensureLocalKeyPair(user.uid);
    if (publicKeyB64) {
      // Race-safe write: if the public profile doc doesn't exist yet
      // (signup-redirect race), create it with the full required shape
      // the Firestore whitelist expects. Otherwise just merge the new
      // publicKey onto the existing doc.
      if (!profile) {
        await setDoc(doc(db, "users", user.uid), {
          uid: user.uid,
          displayName: user.displayName ?? "",
          displayNameLower: (user.displayName ?? "").toLowerCase(),
          photoURL: user.photoURL ?? "",
          publicKey: publicKeyB64,
        });
      } else {
        await setDoc(
          doc(db, "users", user.uid),
          { publicKey: publicKeyB64 },
          { merge: true },
        );
      }
    }
    return { status: "ready", justGenerated: true };
  }

  const settings = await getUserSettings(user.uid);
  if (settings?.recoveryBundle) {
    return { status: "needs-recovery", recoveryBundle: settings.recoveryBundle };
  }
  return { status: "needs-decision" };
}

export async function setupRecoveryCode(user, code) {
  if (!user?.uid) throw new Error("Not signed in.");
  const priv = await loadPrivateKey(user.uid);
  if (!priv) throw new Error("No private key in this browser to back up.");
  const bundle = await buildRecoveryBundle(priv, code);
  await setDoc(
    doc(db, "userSettings", user.uid),
    { recoveryBundle: bundle },
    { merge: true },
  );
}

export async function restoreWithRecoveryCode(user, code) {
  const settings = await getUserSettings(user.uid);
  if (!settings?.recoveryBundle) throw new Error("No recovery bundle on file.");
  const privB64 = await unwrapPrivateKeyFromBundle(
    settings.recoveryBundle,
    code,
  );
  await importPrivateKey(privB64); // sanity check
  localStorage.setItem(LS_PRIV(user.uid), privB64);
}

export async function startFreshKeyPair(user) {
  if (!user?.uid) return;
  localStorage.removeItem(LS_PRIV(user.uid));
  const { publicKeyB64 } = await ensureLocalKeyPair(user.uid);
  if (publicKeyB64) {
    await updateDoc(doc(db, "users", user.uid), { publicKey: publicKeyB64 });
    await setDoc(
      doc(db, "userSettings", user.uid),
      { recoveryBundle: deleteField() },
      { merge: true },
    );
  }
}

export async function clearRecoveryBundle(user) {
  if (!user?.uid) return;
  await setDoc(
    doc(db, "userSettings", user.uid),
    { recoveryBundle: deleteField() },
    { merge: true },
  );
}

export async function hasRecoveryBundle(uid) {
  const settings = await getUserSettings(uid);
  return Boolean(settings?.recoveryBundle);
}
