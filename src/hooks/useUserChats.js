import { useEffect, useMemo, useRef, useState } from "react";
import { listenUserChats, chatDocToDescriptor } from "../services/chatService";
import { getChatKey } from "../lib/chatKeys";
import { decryptText } from "../lib/crypto";
import { toDate } from "../utils/format";

/**
 * Raw subscription. Used by UserChatsProvider — not directly by the UI.
 * The UI should pull from `useUserChats()` via UserChatsContext so we
 * have a single listener per session.
 */
export function useUserChatsSubscription(uid, chatPrefs = {}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(uid));
  const previewCache = useRef(new Map());

  useEffect(() => {
    if (!uid) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let cancelled = false;

    const unsub = listenUserChats(uid, async (chats) => {
      const decorated = await Promise.all(
        chats.map(async (doc) => {
          const desc = chatDocToDescriptor(doc, uid);
          if (!desc) return null;

          const last = doc.lastMessage;
          let lastMessageText = "";

          if (last?.ciphertext) {
            const cacheKey = `${doc.id}|${last.ciphertext}`;
            const cached = previewCache.current.get(doc.id);
            if (cached && cached.key === cacheKey) {
              lastMessageText = cached.text;
            } else {
              const key = await getChatKey(doc.id, doc.wrappedKeys, uid);
              lastMessageText = key
                ? await decryptText(
                    { ciphertext: last.ciphertext, iv: last.iv },
                    key,
                  )
                : "🔒 encrypted";
              previewCache.current.set(doc.id, {
                key: cacheKey,
                text: lastMessageText,
              });
            }
          } else if (last?.text) {
            lastMessageText = last.text;
          }

          const updatedAt = doc.updatedAt ?? null;
          const lastReadAt = doc.lastReadBy?.[uid] ?? null;
          const updatedMs = toDate(updatedAt)?.getTime() ?? 0;
          const lastReadMs = toDate(lastReadAt)?.getTime() ?? 0;
          const unread = !!last && updatedMs > lastReadMs;

          return {
            ...desc,
            date: updatedAt,
            lastMessageText,
            unread,
            // Capture lastReadBy so the message list can compute read-receipt ticks.
            lastReadBy: doc.lastReadBy ?? {},
          };
        }),
      );

      if (cancelled) return;
      setRows(decorated.filter(Boolean));
      setLoading(false);
    });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [uid]);

  // Sort: pinned first, then most recent.
  const chats = useMemo(() => {
    return [...rows].sort((a, b) => {
      const ap = chatPrefs?.[a.id]?.pinned ? 1 : 0;
      const bp = chatPrefs?.[b.id]?.pinned ? 1 : 0;
      if (ap !== bp) return bp - ap;
      const ad = toDate(a.date)?.getTime() ?? 0;
      const bd = toDate(b.date)?.getTime() ?? 0;
      return bd - ad;
    });
  }, [rows, chatPrefs]);

  const unreadCount = useMemo(
    () => chats.reduce((n, c) => n + (c.unread ? 1 : 0), 0),
    [chats],
  );

  return { chats, loading, unreadCount };
}
