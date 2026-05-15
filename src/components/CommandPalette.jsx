import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquare, Search as SearchIcon, Users } from "react-feather";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { useUserChats } from "../context/UserChatsContext";
import { useFriends } from "../hooks/useFriends";
import { openOrCreateDirectChat } from "../services/chatService";
import Avatar from "./Avatar";

export default function CommandPalette({ open, onClose }) {
  const { currentUser } = useAuth();
  const { openChat } = useChatContext();
  const { chats } = useUserChats();
  const { friends } = useFriends(currentUser?.uid);

  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);

  // Reset state every time the palette opens.
  useEffect(() => {
    if (open) {
      setTerm("");
      setActive(0);
      // Focus next tick so the input is in the DOM.
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  // Build a flat, ranked result list:
  // 1) matching chats, 2) matching friends not already in chat list.
  const results = useMemo(() => {
    const q = term.trim().toLowerCase();
    const chatItems = chats
      .filter((c) => !q || c.name?.toLowerCase().includes(q))
      .map((c) => ({
        kind: "chat",
        id: c.id,
        name: c.name || "Unnamed",
        photoURL: c.photoURL,
        secondary: c.type === "group" ? "Group chat" : "Direct message",
        groupBadge: c.type === "group",
      }));

    const chatIds = new Set(chats.map((c) => c.id));
    const friendItems = friends
      .filter((f) => !q || f.displayName?.toLowerCase().includes(q))
      .filter((f) => {
        // Hide friends we already have a DM with in chatItems.
        const dmId = [currentUser?.uid, f.uid].sort().join("_");
        return !chatIds.has(dmId);
      })
      .map((f) => ({
        kind: "friend",
        id: f.uid,
        name: f.displayName || "Friend",
        photoURL: f.photoURL,
        secondary: "Start a new chat",
      }));

    return [...chatItems, ...friendItems].slice(0, 20);
  }, [chats, friends, term, currentUser?.uid]);

  // Keep `active` in range as results change.
  useEffect(() => {
    if (active >= results.length) setActive(0);
  }, [results.length, active]);

  if (!open) return null;

  const choose = async (item) => {
    if (!item) return;
    if (item.kind === "chat") {
      openChat(item.id);
    } else {
      try {
        const chatId = await openOrCreateDirectChat(currentUser, item.id);
        openChat(chatId);
      } catch {
        /* will be reported elsewhere */
      }
    }
    onClose?.();
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose?.();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/30 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-line animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <SearchIcon size={16} className="text-ink-faint" />
          <input
            ref={inputRef}
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
            placeholder="Jump to a chat or friend…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint"
          />
          <kbd className="rounded border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
            Esc
          </kbd>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-faint">
            No matches.
          </p>
        ) : (
          <ul className="max-h-80 overflow-y-auto thin-scroll py-1">
            {results.map((r, i) => (
              <li key={`${r.kind}:${r.id}`}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(r)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${
                    i === active ? "bg-surface-muted" : ""
                  }`}
                >
                  <div className="relative">
                    <Avatar src={r.photoURL} name={r.name} size={32} />
                    {r.groupBadge && (
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-brand text-white">
                        <Users size={8} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.name}</p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {r.secondary}
                    </p>
                  </div>
                  <MessageSquare size={14} className="text-ink-faint" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between border-t border-line bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted">
          <span>↑↓ to navigate</span>
          <span>↵ to open</span>
        </div>
      </div>
    </div>
  );
}
