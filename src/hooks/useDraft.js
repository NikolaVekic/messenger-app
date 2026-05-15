import { useEffect, useRef, useState } from "react";

const KEY = (chatId) => `mko:draft:${chatId}`;

/** Per-chat draft persisted in localStorage. */
export function useDraft(chatId) {
  const [text, setText] = useState("");
  const ready = useRef(false);

  // Load on chat change.
  useEffect(() => {
    ready.current = false;
    if (!chatId) {
      setText("");
      return;
    }
    setText(localStorage.getItem(KEY(chatId)) ?? "");
    ready.current = true;
  }, [chatId]);

  // Save (debounced) whenever text changes.
  useEffect(() => {
    if (!chatId || !ready.current) return;
    const t = setTimeout(() => {
      if (text) localStorage.setItem(KEY(chatId), text);
      else localStorage.removeItem(KEY(chatId));
    }, 250);
    return () => clearTimeout(t);
  }, [chatId, text]);

  const clear = () => {
    if (chatId) localStorage.removeItem(KEY(chatId));
    setText("");
  };

  return { text, setText, clear };
}
