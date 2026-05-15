import {
  Timestamp,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { v4 as uuid } from "uuid";
import { db } from "../lib/firebase";
import { directChatId } from "../utils/format";
import {
  encryptText,
  generateChatKey,
  importPublicKey,
  wrapChatKeyForPublic,
} from "../lib/crypto";
import { forgetChatKey, getChatKey } from "../lib/chatKeys";
import { getUserById } from "./userService";

/**
 * Encrypted data model:
 *
 *   chats/{chatId} {
 *     type: "dm" | "group",
 *     members: string[],
 *     memberInfo: { [uid]: { displayName, photoURL } },
 *     wrappedKeys: { [uid]: base64 },   // chat key, wrapped with each member's public key
 *     name?, photoURL?,
 *     messages: [
 *       {
 *         id, senderId, senderName, date,
 *         ciphertext, iv,        // E2EE payload
 *         deleted?: true         // soft-delete marker (ciphertext/iv cleared)
 *       }
 *     ],
 *     lastMessage: { ciphertext, iv } | null,
 *     updatedAt: Timestamp
 *   }
 *
 * Legacy (pre-E2EE) docs may have plaintext `messages[].text` and
 * `lastMessage.text` — both shapes are handled by the renderers.
 */

// ---------- listeners ----------

export function listenUserChats(uid, cb) {
  if (!uid) return () => {};
  const q = query(
    collection(db, "chats"),
    where("members", "array-contains", uid),
  );
  return onSnapshot(q, (snap) =>
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
  );
}

export function listenChatDoc(chatId, cb) {
  if (!chatId) return () => {};
  return onSnapshot(doc(db, "chats", chatId), (snap) => {
    cb(snap.exists() ? { id: snap.id, ...snap.data() } : null);
  });
}

// ---------- chat creation ----------

async function buildWrappedKeysFor(members) {
  // members: [{ uid, publicKey }]
  const chatKey = await generateChatKey();
  const wrappedKeys = {};
  for (const m of members) {
    if (!m.publicKey) continue;
    const pub = await importPublicKey(m.publicKey);
    wrappedKeys[m.uid] = await wrapChatKeyForPublic(chatKey, pub);
  }
  return { chatKey, wrappedKeys };
}

/**
 * Open or create a 1:1 chat between two friends. Requires the target
 * user's profile (with publicKey) to be loadable.
 */
export async function openOrCreateDirectChat(currentUser, otherUid) {
  const other = await getUserById(otherUid);
  if (!other) throw new Error("That user no longer exists.");

  const id = directChatId(currentUser.uid, otherUid);
  const chatRef = doc(db, "chats", id);
  const chatSnap = await getDoc(chatRef);

  const memberInfo = {
    [currentUser.uid]: {
      displayName: currentUser.displayName ?? "",
      photoURL: currentUser.photoURL ?? "",
    },
    [other.uid]: {
      displayName: other.displayName ?? "",
      photoURL: other.photoURL ?? "",
    },
  };

  if (!chatSnap.exists()) {
    // Need both public keys to E2EE this chat. If either is missing,
    // fall back to a plaintext chat (so the app still functions).
    const myProfile = await getUserById(currentUser.uid);
    const canEncrypt = myProfile?.publicKey && other?.publicKey;

    const base = {
      type: "dm",
      members: [currentUser.uid, other.uid].sort(),
      memberInfo,
      messages: [],
      lastMessage: null,
      updatedAt: serverTimestamp(),
    };

    if (canEncrypt) {
      const { wrappedKeys } = await buildWrappedKeysFor([
        { uid: currentUser.uid, publicKey: myProfile.publicKey },
        { uid: other.uid, publicKey: other.publicKey },
      ]);
      await setDoc(chatRef, { ...base, wrappedKeys });
    } else {
      await setDoc(chatRef, base);
    }
  } else {
    // Keep current user's denormalized info fresh.
    await updateDoc(chatRef, {
      [`memberInfo.${currentUser.uid}`]: memberInfo[currentUser.uid],
    });

    // Backfill encryption for legacy DM docs (created before we shipped E2EE).
    const existing = chatSnap.data();
    if (!existing.wrappedKeys) {
      const myProfile = await getUserById(currentUser.uid);
      if (myProfile?.publicKey && other?.publicKey) {
        const { wrappedKeys } = await buildWrappedKeysFor([
          { uid: currentUser.uid, publicKey: myProfile.publicKey },
          { uid: other.uid, publicKey: other.publicKey },
        ]);
        await updateDoc(chatRef, { wrappedKeys });
      }
    }
  }

  return id;
}

/**
 * Create a group chat from a list of accepted friends.
 *  - friends: [{ uid, displayName, photoURL, publicKey }]
 *  - currentUser provides displayName/photoURL and the inviter's own publicKey is fetched.
 *
 * Returns the new chat id.
 */
export async function createGroupChat(currentUser, friends, name = "") {
  if (!friends || friends.length === 0) {
    throw new Error("Pick at least one friend.");
  }
  const me = await getUserById(currentUser.uid);
  if (!me?.publicKey) {
    throw new Error("Your encryption key isn't set up yet. Try refreshing.");
  }
  const missingKey = friends.find((f) => !f.publicKey);
  if (missingKey) {
    throw new Error(
      `${missingKey.displayName || "A friend"} hasn't signed in since encryption was enabled.`,
    );
  }

  const id = uuid();
  const allMemberObjects = [
    { uid: currentUser.uid, displayName: currentUser.displayName ?? "", photoURL: currentUser.photoURL ?? "" },
    ...friends.map((f) => ({
      uid: f.uid,
      displayName: f.displayName ?? "",
      photoURL: f.photoURL ?? "",
    })),
  ];

  const memberInfo = {};
  for (const m of allMemberObjects) {
    memberInfo[m.uid] = { displayName: m.displayName, photoURL: m.photoURL };
  }

  const { wrappedKeys } = await buildWrappedKeysFor([
    { uid: currentUser.uid, publicKey: me.publicKey },
    ...friends.map((f) => ({ uid: f.uid, publicKey: f.publicKey })),
  ]);

  await setDoc(doc(db, "chats", id), {
    type: "group",
    name: name?.trim() || defaultGroupName(allMemberObjects, currentUser.uid),
    photoURL: "",
    createdBy: currentUser.uid,
    members: allMemberObjects.map((m) => m.uid),
    memberInfo,
    wrappedKeys,
    messages: [],
    lastMessage: null,
    updatedAt: serverTimestamp(),
  });

  return id;
}

// ---------- sending / deleting ----------

export async function sendEncryptedMessage({
  chat,
  currentUser,
  chatKey,
  text,
  replyTo,   // optional: { messageId, senderName, snippet, senderId }
  imageUrl,  // optional: Firebase Storage URL (NOT E2EE — see security note)
  gif,       // optional: { url, w, h } from Tenor (also NOT E2EE)
}) {
  const trimmed = (text ?? "").trim();
  const hasAttachment = !!imageUrl || !!gif?.url;
  if (!trimmed && !hasAttachment) return;
  if (!chatKey && trimmed) {
    throw new Error("Chat key is unavailable; can't send text.");
  }

  // Encrypt text body (if any).
  let cipherFields = {};
  if (trimmed) {
    const payload = await encryptText(trimmed, chatKey);
    cipherFields = { ciphertext: payload.ciphertext, iv: payload.iv };
  }

  // Encrypt reply snippet (if any) so the server can't read it.
  let replyToCipher = null;
  if (replyTo?.messageId && chatKey) {
    const snippetPayload = await encryptText(
      (replyTo.snippet ?? "").slice(0, 160),
      chatKey,
    );
    replyToCipher = {
      messageId: replyTo.messageId,
      senderId: replyTo.senderId ?? null,
      senderName: replyTo.senderName ?? "",
      ciphertext: snippetPayload.ciphertext,
      iv: snippetPayload.iv,
    };
  }

  const message = {
    id: uuid(),
    senderId: currentUser.uid,
    senderName: currentUser.displayName ?? "",
    date: Timestamp.now(),
    ...cipherFields,
    ...(imageUrl ? { imageUrl } : {}),
    ...(gif ? { gif: { url: gif.url, w: gif.w, h: gif.h } } : {}),
    ...(replyToCipher ? { replyTo: replyToCipher } : {}),
  };

  // For the lastMessage preview: if the message has a body, encrypt it.
  // For attachment-only sends, store a plaintext hint so the sidebar
  // shows a meaningful label without needing to decrypt anything.
  let lastMessage;
  if (trimmed) {
    lastMessage = { ciphertext: cipherFields.ciphertext, iv: cipherFields.iv };
  } else if (imageUrl) {
    lastMessage = { text: "📷 Photo" };
  } else {
    lastMessage = { text: "🎞️ GIF" };
  }

  await updateDoc(doc(db, "chats", chat.id), {
    messages: arrayUnion(message),
    lastMessage,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Edit an existing text message in-place. Re-encrypts with the current
 * chat key, sets `editedAt`. Only the sender should call this (the rule
 * permits the write because they're a member, but the UI enforces the
 * "own messages only" constraint).
 */
export async function editMessage({ chat, message, chatKey, newText }) {
  const trimmed = (newText ?? "").trim();
  if (!trimmed) throw new Error("Message can't be empty.");
  if (!chatKey) throw new Error("Chat key is unavailable; can't edit.");

  const ref = doc(db, "chats", chat.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const messages = data.messages ?? [];
  const idx = messages.findIndex((m) => m.id === message.id);
  if (idx === -1) return;

  const payload = await encryptText(trimmed, chatKey);
  const updated = {
    ...messages[idx],
    ciphertext: payload.ciphertext,
    iv: payload.iv,
    editedAt: Timestamp.now(),
  };
  const next = [
    ...messages.slice(0, idx),
    updated,
    ...messages.slice(idx + 1),
  ];

  const patch = { messages: next };
  // If this was the last message, update the preview too.
  if (idx === messages.length - 1) {
    patch.lastMessage = { ciphertext: payload.ciphertext, iv: payload.iv };
  }
  await updateDoc(ref, patch);
}

/**
 * Soft-delete a message. The whole message is rewritten with `deleted: true`
 * and the ciphertext cleared. Only the sender should call this (UI-enforced).
 */
export async function deleteMessage({ chat, message }) {
  const ref = doc(db, "chats", chat.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const messages = data.messages ?? [];
  const idx = messages.findIndex((m) => m.id === message.id);
  if (idx === -1) return;

  const tombstone = {
    id: message.id,
    senderId: message.senderId,
    senderName: message.senderName ?? "",
    date: message.date ?? Timestamp.now(),
    deleted: true,
  };
  const next = [...messages.slice(0, idx), tombstone, ...messages.slice(idx + 1)];

  const patch = { messages: next };
  // If this was the last message, update the preview too.
  if (idx === messages.length - 1) {
    patch.lastMessage = null;
  }
  await updateDoc(ref, patch);
}

// ---------- typing / read receipts / reactions / replies ----------

/**
 * Write the current user's typing timestamp. Callers should rate-limit
 * (we do, in useTypingPing) so this isn't hit on every keystroke.
 */
export async function pingTyping(chatId, uid) {
  if (!chatId || !uid) return;
  try {
    await updateDoc(doc(db, "chats", chatId), {
      [`typingBy.${uid}`]: Timestamp.now(),
    });
  } catch {
    // best effort
  }
}

/** Stamp the current user's read receipt for this chat. */
export async function markChatRead(chatId, uid) {
  if (!chatId || !uid) return;
  try {
    await updateDoc(doc(db, "chats", chatId), {
      [`lastReadBy.${uid}`]: serverTimestamp(),
    });
  } catch {
    // best effort
  }
}

/**
 * Toggle a reaction on a message (one reaction per emoji per user).
 */
export async function toggleReaction({ chat, message, emoji, uid }) {
  const ref = doc(db, "chats", chat.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const messages = data.messages ?? [];
  const idx = messages.findIndex((m) => m.id === message.id);
  if (idx === -1) return;

  const target = messages[idx];
  const reactions = { ...(target.reactions ?? {}) };
  const current = new Set(reactions[emoji] ?? []);
  if (current.has(uid)) current.delete(uid);
  else current.add(uid);
  if (current.size === 0) delete reactions[emoji];
  else reactions[emoji] = Array.from(current);

  const next = [
    ...messages.slice(0, idx),
    { ...target, reactions },
    ...messages.slice(idx + 1),
  ];
  await updateDoc(ref, { messages: next });
}

// ---------- group admin ----------

/** Anyone in a group can change the group photo. */
export async function updateGroupPhoto(chat, photoURL) {
  if (chat.type !== "group") throw new Error("Only groups have a photo.");
  await updateDoc(doc(db, "chats", chat.id), { photoURL });
}

/** Only the creator can rename the group. */
export async function renameGroup(chat, newName) {
  if (chat.type !== "group") throw new Error("Only groups can be renamed.");
  const trimmed = (newName ?? "").trim();
  if (!trimmed) throw new Error("Name can't be empty.");
  await updateDoc(doc(db, "chats", chat.id), { name: trimmed });
}

/**
 * Add a friend to an existing group. Wraps the existing chat key with
 * their public key so they can decrypt from now on. (They'll be able to
 * read past messages too, since the key didn't change.)
 */
export async function addGroupMember(chat, friend, currentUser) {
  if (chat.type !== "group") throw new Error("Only groups can have members added.");

  const profile = await getUserById(friend.uid);
  if (!profile?.publicKey) {
    throw new Error(
      `${friend.displayName || "That friend"} hasn't signed in since encryption was enabled.`,
    );
  }

  const chatKey = await getChatKey(chat.id, chat.wrappedKeys, currentUser.uid);
  if (!chatKey) throw new Error("Can't read this chat's encryption key.");

  const pub = await importPublicKey(profile.publicKey);
  const wrappedForNew = await wrapChatKeyForPublic(chatKey, pub);

  await updateDoc(doc(db, "chats", chat.id), {
    members: arrayUnion(friend.uid),
    [`memberInfo.${friend.uid}`]: {
      displayName: profile.displayName ?? friend.displayName ?? "",
      photoURL: profile.photoURL ?? friend.photoURL ?? "",
    },
    [`wrappedKeys.${friend.uid}`]: wrappedForNew,
  });
}

/**
 * Creator removes a member. Their wrappedKey is dropped from the chat;
 * future reads are blocked at the rule level. (Their browser may still
 * hold a cached copy of the AES key — see security caveats.)
 */
export async function removeGroupMember(chat, uid) {
  if (chat.type !== "group") throw new Error("Only groups can have members removed.");
  const ref = doc(db, "chats", chat.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const remaining = (data.members ?? []).filter((u) => u !== uid);
  if (remaining.length === data.members?.length) return; // not a member

  await updateDoc(ref, {
    members: remaining,
    [`memberInfo.${uid}`]: deleteField(),
    [`wrappedKeys.${uid}`]: deleteField(),
  });
}

/** Anyone can leave the group they're in. If they're the last member, the group is deleted. */
export async function leaveGroup(chat, currentUser) {
  if (chat.type !== "group") throw new Error("Only groups can be left.");
  const ref = doc(db, "chats", chat.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const remaining = (data.members ?? []).filter((u) => u !== currentUser.uid);

  if (remaining.length === 0) {
    await deleteDoc(ref);
    forgetChatKey(chat.id);
    return;
  }

  await updateDoc(ref, {
    members: remaining,
    [`memberInfo.${currentUser.uid}`]: deleteField(),
    [`wrappedKeys.${currentUser.uid}`]: deleteField(),
  });
  forgetChatKey(chat.id);
}

/** Only the creator can delete the whole group. */
export async function deleteGroup(chat) {
  if (chat.type !== "group") throw new Error("Only groups can be deleted.");
  await deleteDoc(doc(db, "chats", chat.id));
  forgetChatKey(chat.id);
}

/**
 * Delete a chat for *both* parties:
 *   - DMs: either participant can delete.
 *   - Groups: only the creator (same constraint as deleteGroup).
 *
 * Removes the chat doc; the other side's real-time listener will then
 * see it disappear from their chat list. (Cloudinary attachments become
 * orphans — out of client's permission scope to delete.)
 */
export async function deleteChat(chat) {
  if (!chat?.id) return;
  await deleteDoc(doc(db, "chats", chat.id));
  forgetChatKey(chat.id);
}

// ---------- helpers ----------

function defaultGroupName(memberObjects, currentUid) {
  const names = memberObjects
    .filter((m) => m.uid !== currentUid)
    .map((m) => m.displayName)
    .filter(Boolean);
  if (names.length === 0) return "Group chat";
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} others`;
}

/** Build a UI-friendly chat descriptor from a raw chat doc. */
export function chatDocToDescriptor(chatDoc, currentUid) {
  if (!chatDoc) return null;
  if (chatDoc.type === "group") {
    return {
      id: chatDoc.id,
      type: "group",
      name: chatDoc.name || "Group chat",
      photoURL: chatDoc.photoURL || "",
      members: chatDoc.members || [],
      memberInfo: chatDoc.memberInfo || {},
      wrappedKeys: chatDoc.wrappedKeys,
      createdBy: chatDoc.createdBy || null,
    };
  }
  const otherUid = (chatDoc.members || []).find((u) => u !== currentUid);
  const info = chatDoc.memberInfo?.[otherUid] || {};
  return {
    id: chatDoc.id,
    type: "dm",
    name: info.displayName || "",
    photoURL: info.photoURL || "",
    members: chatDoc.members || [],
    wrappedKeys: chatDoc.wrappedKeys,
  };
}

/** Pull-through helper for callers that need to drop a cached key. */
export { forgetChatKey };
