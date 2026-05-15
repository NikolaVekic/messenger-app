import { useEffect, useRef, useState } from "react";
import { listenChatDoc, markChatRead } from "../services/chatService";
import { getChatKey } from "../lib/chatKeys";
import { decryptText } from "../lib/crypto";

// Module-level cache so re-opening a chat doesn't redo decryption.
//   chatId -> Map<messageId, { ciphertext, text, replyCipher, replySnippet }>
const decryptCache = new Map();

function getMessageCache(chatId) {
  let map = decryptCache.get(chatId);
  if (!map) {
    map = new Map();
    decryptCache.set(chatId, map);
  }
  return map;
}

export function clearMessageDecryptionCache() {
  decryptCache.clear();
}

/**
 * Subscribe to a chat doc, decrypt its messages (skipping work already
 * done — typing pings, reactions, lastReadBy changes don't trigger
 * re-decryption of unchanged ciphertexts).
 *
 * Returns:
 *   - messages   decrypted message[]
 *   - rawDoc     the full chat doc (typingBy, lastReadBy, etc.)
 *   - chatKey    the unwrapped AES key
 *   - loading
 */
export function useChatMessages(chat, currentUid, { onNewIncoming } = {}) {
  const [messages, setMessages] = useState([]);
  const [rawDoc, setRawDoc] = useState(null);
  const [chatKey, setChatKey] = useState(null);
  const [loading, setLoading] = useState(Boolean(chat?.id));
  const seenIds = useRef(new Set());
  const onNewIncomingRef = useRef(onNewIncoming);
  onNewIncomingRef.current = onNewIncoming;

  useEffect(() => {
    if (!chat?.id || !currentUid) {
      setMessages([]);
      setRawDoc(null);
      setChatKey(null);
      setLoading(false);
      seenIds.current = new Set();
      return;
    }

    setLoading(true);
    let cancelled = false;
    let firstSnapshot = true;
    const cache = getMessageCache(chat.id);

    const unsub = listenChatDoc(chat.id, async (doc) => {
      if (cancelled || !doc) return;
      setRawDoc(doc);
      const raw = doc.messages ?? [];
      const key = await getChatKey(doc.id, doc.wrappedKeys, currentUid);
      if (cancelled) return;
      setChatKey(key);

      const decrypted = await Promise.all(
        raw.map(async (m) => {
          if (m.deleted) return { ...m, text: "", deleted: true };

          // ---- main body ----
          let text = "";
          if (m.ciphertext) {
            const cached = cache.get(m.id);
            if (cached?.ciphertext === m.ciphertext) {
              text = cached.text;
            } else if (key) {
              text = await decryptText(
                { ciphertext: m.ciphertext, iv: m.iv },
                key,
              );
              cache.set(m.id, {
                ...(cache.get(m.id) ?? {}),
                ciphertext: m.ciphertext,
                text,
              });
            } else {
              text = "[encrypted]";
            }
          } else if (m.text) {
            text = m.text;
          }

          // ---- reply snippet ----
          let replyTo = m.replyTo ?? null;
          if (replyTo?.ciphertext) {
            const cached = cache.get(m.id);
            if (cached?.replyCipher === replyTo.ciphertext) {
              replyTo = { ...replyTo, snippet: cached.replySnippet };
            } else if (key) {
              const snippet = await decryptText(
                { ciphertext: replyTo.ciphertext, iv: replyTo.iv },
                key,
              );
              cache.set(m.id, {
                ...(cache.get(m.id) ?? {}),
                replyCipher: replyTo.ciphertext,
                replySnippet: snippet,
              });
              replyTo = { ...replyTo, snippet };
            } else {
              replyTo = { ...replyTo, snippet: "[encrypted]" };
            }
          }

          return { ...m, text, replyTo };
        }),
      );

      if (cancelled) return;
      setMessages(decrypted);
      setLoading(false);

      // Notify on truly-new incoming messages (skip first snapshot).
      if (firstSnapshot) {
        for (const m of decrypted) seenIds.current.add(m.id);
        firstSnapshot = false;
      } else {
        for (const m of decrypted) {
          if (!seenIds.current.has(m.id)) {
            seenIds.current.add(m.id);
            if (m.senderId !== currentUid && !m.deleted) {
              onNewIncomingRef.current?.(m);
            }
          }
        }
      }
    });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [chat?.id, currentUid]);

  // Mark chat as read when it's open & visible.
  useEffect(() => {
    if (!chat?.id || !currentUid || messages.length === 0) return;
    if (document.visibilityState !== "visible") return;
    markChatRead(chat.id, currentUid);
  }, [chat?.id, currentUid, messages.length]);

  return { messages, rawDoc, chatKey, loading };
}
