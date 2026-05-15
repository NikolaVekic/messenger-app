import { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";

/**
 * Per-user chat preferences:
 *   userSettings/{uid}.chatPrefs.{chatId} = { pinned, mutedUntil }
 *
 * Lives on the *private* settings doc — only the user can read or write
 * their own prefs, so we don't leak pin/mute state to other members.
 */
export function useChatPrefs(uid) {
  const [prefs, setPrefs] = useState({});

  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(doc(db, "userSettings", uid), (snap) => {
      setPrefs(snap.exists() ? snap.data()?.chatPrefs ?? {} : {});
    });
    return unsub;
  }, [uid]);

  return prefs;
}

export async function setPinned(uid, chatId, pinned) {
  if (!uid || !chatId) return;
  await setDoc(
    doc(db, "userSettings", uid),
    { chatPrefs: { [chatId]: { pinned: !!pinned } } },
    { merge: true },
  );
}

export async function setMuted(uid, chatId, muted) {
  if (!uid || !chatId) return;
  await setDoc(
    doc(db, "userSettings", uid),
    {
      chatPrefs: {
        [chatId]: { mutedUntil: muted ? 8_640_000_000_000 : null },
      },
    },
    { merge: true },
  );
}

export function isChatPinned(prefs, chatId) {
  return !!prefs?.[chatId]?.pinned;
}
export function isChatMuted(prefs, chatId) {
  const u = prefs?.[chatId]?.mutedUntil;
  return !!u && u > Date.now();
}
