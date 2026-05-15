import { useEffect, useRef } from "react";
import { pingTyping } from "../services/chatService";
import { toDate } from "../utils/format";

const PING_INTERVAL_MS = 3_500;
const STALE_AFTER_MS = 6_000;

/**
 * Returns a `notifyTyping()` callback for the composer. Calling it
 * sends one Firestore write at most every PING_INTERVAL_MS.
 */
export function useTypingPing(chatId, uid) {
  const lastSent = useRef(0);

  return () => {
    if (!chatId || !uid) return;
    const now = Date.now();
    if (now - lastSent.current < PING_INTERVAL_MS) return;
    lastSent.current = now;
    pingTyping(chatId, uid);
  };
}

/**
 * Derive the list of typing users from a chat doc's `typingBy` map.
 * Filters out the current user and entries older than STALE_AFTER_MS.
 */
export function getActiveTypers(typingBy, currentUid, memberInfo) {
  if (!typingBy) return [];
  const now = Date.now();
  return Object.entries(typingBy)
    .filter(([uid]) => uid !== currentUid)
    .filter(([, ts]) => {
      const d = toDate(ts);
      return d && now - d.getTime() < STALE_AFTER_MS;
    })
    .map(([uid]) => ({
      uid,
      displayName: memberInfo?.[uid]?.displayName ?? "Someone",
    }));
}

