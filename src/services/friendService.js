import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { directChatId } from "../utils/format";

function blockId(blocker, blocked) {
  return `${blocker}_${blocked}`;
}

/**
 *  friendRequests/{requestId} {
 *    from, to,
 *    fromInfo: { displayName, photoURL },
 *    toInfo:   { displayName, photoURL },
 *    status: "pending" | "accepted" | "declined",
 *    createdAt
 *  }
 *
 *  friendships/{friendshipId}  (id = sorted-uids joined with "_")
 *  {
 *    members: [uidA, uidB],
 *    membersInfo: { [uid]: { displayName, photoURL } },
 *    createdAt
 *  }
 */

export function friendshipId(a, b) {
  return directChatId(a, b);
}

// ---------- requests ----------

export async function sendFriendRequest(currentUser, target) {
  if (!currentUser || !target) return;
  if (currentUser.uid === target.uid) {
    throw new Error("You can't send a request to yourself.");
  }

  // Block check (either direction).
  const myBlock = await getDoc(
    doc(db, "blocks", blockId(currentUser.uid, target.uid)),
  );
  if (myBlock.exists()) {
    throw new Error("You've blocked this user. Unblock them first.");
  }
  // We can read our own incoming-block check too, since rules allow reads
  // for either party.
  const theirBlock = await getDoc(
    doc(db, "blocks", blockId(target.uid, currentUser.uid)),
  );
  if (theirBlock.exists()) {
    throw new Error("You can't send a request to this user.");
  }

  // Already friends?
  const fSnap = await getDoc(
    doc(db, "friendships", friendshipId(currentUser.uid, target.uid)),
  );
  if (fSnap.exists()) throw new Error("You're already friends.");

  // Duplicate / opposite request already pending?
  const dupes = await getDocs(
    query(
      collection(db, "friendRequests"),
      where("status", "==", "pending"),
      where("from", "in", [currentUser.uid, target.uid]),
    ),
  );
  const exists = dupes.docs.some((d) => {
    const r = d.data();
    return (
      (r.from === currentUser.uid && r.to === target.uid) ||
      (r.from === target.uid && r.to === currentUser.uid)
    );
  });
  if (exists) throw new Error("A request between you two already exists.");

  await addDoc(collection(db, "friendRequests"), {
    from: currentUser.uid,
    to: target.uid,
    fromInfo: {
      displayName: currentUser.displayName ?? "",
      photoURL: currentUser.photoURL ?? "",
    },
    toInfo: {
      displayName: target.displayName ?? "",
      photoURL: target.photoURL ?? "",
    },
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

export function listenIncomingRequests(uid, cb) {
  if (!uid) return () => {};
  const q = query(
    collection(db, "friendRequests"),
    where("to", "==", uid),
    where("status", "==", "pending"),
  );
  return onSnapshot(q, (snap) =>
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
  );
}

export function listenOutgoingRequests(uid, cb) {
  if (!uid) return () => {};
  const q = query(
    collection(db, "friendRequests"),
    where("from", "==", uid),
    where("status", "==", "pending"),
  );
  return onSnapshot(q, (snap) =>
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
  );
}

export async function acceptFriendRequest(req) {
  if (!req?.id) return;
  const id = friendshipId(req.from, req.to);
  await setDoc(doc(db, "friendships", id), {
    members: [req.from, req.to].sort(),
    membersInfo: {
      [req.from]: req.fromInfo,
      [req.to]: req.toInfo,
    },
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "friendRequests", req.id), { status: "accepted" });
}

export async function declineFriendRequest(req) {
  if (!req?.id) return;
  await updateDoc(doc(db, "friendRequests", req.id), { status: "declined" });
}

export async function cancelFriendRequest(req) {
  if (!req?.id) return;
  await deleteDoc(doc(db, "friendRequests", req.id));
}

// ---------- friendships ----------

export function listenFriends(uid, cb) {
  if (!uid) return () => {};
  const q = query(
    collection(db, "friendships"),
    where("members", "array-contains", uid),
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs.map((d) => {
      const data = d.data();
      const otherUid = data.members.find((u) => u !== uid);
      const info = data.membersInfo?.[otherUid] || {};
      return {
        id: d.id,
        uid: otherUid,
        displayName: info.displayName ?? "",
        photoURL: info.photoURL ?? "",
      };
    });
    cb(list);
  });
}

export async function removeFriend(friendshipDocId) {
  if (!friendshipDocId) return;
  await deleteDoc(doc(db, "friendships", friendshipDocId));
}

// ---------- blocks ----------
//   blocks/{blockerUid_blockedUid}: { blocker, blocked, at, blockedInfo }
//
// Blocking is a one-way action. The block doc id encodes the direction
// so we can do an O(1) check from either side.

export async function blockUser(currentUser, target) {
  if (!currentUser || !target) return;
  if (currentUser.uid === target.uid) {
    throw new Error("You can't block yourself.");
  }
  // Remove friendship (if any) so they can't reach you via existing DM.
  await deleteDoc(
    doc(db, "friendships", friendshipId(currentUser.uid, target.uid)),
  ).catch(() => {});
  // Write block doc.
  await setDoc(doc(db, "blocks", blockId(currentUser.uid, target.uid)), {
    blocker: currentUser.uid,
    blocked: target.uid,
    blockedInfo: {
      displayName: target.displayName ?? "",
      photoURL: target.photoURL ?? "",
    },
    at: serverTimestamp(),
  });
}

export async function unblockUser(currentUid, blockedUid) {
  if (!currentUid || !blockedUid) return;
  await deleteDoc(doc(db, "blocks", blockId(currentUid, blockedUid)));
}

export function listenBlocks(uid, cb) {
  if (!uid) return () => {};
  const q = query(collection(db, "blocks"), where("blocker", "==", uid));
  return onSnapshot(q, (snap) =>
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
  );
}
