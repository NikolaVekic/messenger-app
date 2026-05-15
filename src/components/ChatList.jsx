import { useState } from "react";
import {
  BellOff,
  Bookmark,
  MoreHorizontal,
  Trash2,
  Users,
} from "react-feather";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { useUserChats } from "../context/UserChatsContext";
import { useToast } from "../context/ToastContext";
import {
  isChatMuted,
  isChatPinned,
  setMuted,
  setPinned,
} from "../hooks/useChatPrefs";
import { deleteChat } from "../services/chatService";
import { formatChatListTime } from "../utils/format";
import Avatar from "./Avatar";
import Skeleton from "./Skeleton";

export default function ChatList() {
  const { currentUser } = useAuth();
  const { view, selectedChatId, openChat, closeChat } = useChatContext();
  const { chats, loading, chatPrefs } = useUserChats();
  const { success, error: toastError } = useToast();
  const [menuFor, setMenuFor] = useState(null);

  const togglePin = async (chatId) => {
    const next = !isChatPinned(chatPrefs, chatId);
    try {
      await setPinned(currentUser.uid, chatId, next);
      success(next ? "Pinned to top" : "Unpinned");
    } catch (e) {
      toastError(e.message);
    } finally {
      setMenuFor(null);
    }
  };
  const toggleMute = async (chatId) => {
    const next = !isChatMuted(chatPrefs, chatId);
    try {
      await setMuted(currentUser.uid, chatId, next);
      success(next ? "Notifications muted" : "Notifications on");
    } catch (e) {
      toastError(e.message);
    } finally {
      setMenuFor(null);
    }
  };

  const handleDeleteChat = async (chat) => {
    setMenuFor(null);
    const label =
      chat.type === "group"
        ? "Delete this group for everyone? This can't be undone."
        : "Delete this chat for both you and your friend? This can't be undone.";
    if (!confirm(label)) return;
    try {
      await deleteChat(chat);
      if (selectedChatId === chat.id) closeChat();
      success("Chat deleted");
    } catch (e) {
      toastError(
        e.message ||
          (chat.type === "group"
            ? "Only the creator can delete a group."
            : "Couldn't delete the chat."),
      );
    }
  };

  // We always render a flex-1 region in this slot so the sidebar's
  // bottom UserBar stays anchored to the bottom even when this list is
  // hidden (Friends / Settings views) or empty.
  if (view !== "chats") return <div className="flex-1" aria-hidden="true" />;

  if (loading) {
    return (
      <ul className="flex-1 space-y-2 overflow-hidden p-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 py-1">
            <Skeleton className="h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-32 rounded" />
              <Skeleton className="h-3 w-44 rounded" />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (chats.length === 0) {
    return (
      <div className="flex-1 px-4 py-6 text-sm text-ink-faint">
        No conversations yet. Add a friend, then message them.
      </div>
    );
  }

  return (
    <ul className="flex-1 overflow-y-auto thin-scroll">
      {chats.map((chat) => {
        const isActive = selectedChatId === chat.id;
        const showUnread = chat.unread && !isActive;
        const pinned = isChatPinned(chatPrefs, chat.id);
        const muted = isChatMuted(chatPrefs, chat.id);
        return (
          <li key={chat.id} className="group/row relative">
            <button
              type="button"
              onClick={() => openChat(chat.id)}
              className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${
                isActive ? "bg-brand/10 text-ink" : "hover:bg-surface-muted"
              }`}
            >
              <div className="relative">
                <Avatar src={chat.photoURL} name={chat.name} size={44} />
                {chat.type === "group" && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-white">
                    <Users size={10} />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className={`truncate text-sm ${
                      showUnread ? "font-semibold text-ink" : "font-medium"
                    }`}
                  >
                    {chat.name || "Unnamed chat"}
                  </p>
                  <span
                    className={`shrink-0 text-[11px] ${
                      showUnread ? "font-semibold text-brand" : "text-ink-faint"
                    }`}
                  >
                    {formatChatListTime(chat.date)}
                  </span>
                </div>
                <p
                  className={`flex items-center gap-1.5 truncate text-xs ${
                    showUnread ? "font-medium text-ink" : "text-ink-muted"
                  }`}
                >
                  {pinned && <Bookmark size={11} className="shrink-0 text-ink-faint" />}
                  {muted && <BellOff size={11} className="shrink-0 text-ink-faint" />}
                  <span className="truncate">
                    {chat.lastMessageText ||
                      (chat.type === "group" ? "Group chat" : "Say hi 👋")}
                  </span>
                </p>
              </div>
              {showUnread && !muted && (
                <span className="ml-1 h-2 w-2 shrink-0 rounded-full bg-brand" />
              )}
            </button>

            {/* Row context menu trigger — positioned at the bottom so it
                doesn't overlap the timestamp in the top-right corner. */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuFor(menuFor === chat.id ? null : chat.id);
              }}
              className="absolute right-2 bottom-1.5 rounded-full bg-surface/80 p-1 text-ink-muted opacity-0 backdrop-blur-sm transition hover:bg-surface hover:text-ink group-hover/row:opacity-100 focus:opacity-100"
              aria-label="More"
            >
              <MoreHorizontal size={14} />
            </button>

            {menuFor === chat.id && (
              <div
                className="absolute right-2 top-full z-10 mt-1 w-44 overflow-hidden rounded-lg border border-line bg-surface shadow-card animate-fade-in"
                onMouseLeave={() => setMenuFor(null)}
              >
                <MenuItem
                  icon={<Bookmark size={12} />}
                  label={pinned ? "Unpin chat" : "Pin chat"}
                  onClick={() => togglePin(chat.id)}
                />
                <MenuItem
                  icon={<BellOff size={12} />}
                  label={muted ? "Unmute notifications" : "Mute notifications"}
                  onClick={() => toggleMute(chat.id)}
                />
                <div className="my-1 h-px bg-line" />
                <MenuItem
                  icon={<Trash2 size={12} />}
                  label="Delete chat"
                  danger
                  onClick={() => handleDeleteChat(chat)}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function MenuItem({ icon, label, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-surface-muted ${
        danger ? "text-red-600 hover:bg-red-50" : ""
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
