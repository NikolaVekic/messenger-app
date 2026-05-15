import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useUserChats } from "../context/UserChatsContext";
import { isChatMuted } from "../hooks/useChatPrefs";
import { useChatMessages } from "../hooks/useChatMessages";
import { toDate } from "../utils/format";
import {
  deleteMessage,
  toggleReaction,
} from "../services/chatService";
import {
  ensureNotificationPermission,
  showMessageNotification,
} from "../services/notificationService";
import { getActiveTypers } from "../hooks/useTyping";
import MessageBubble from "./MessageBubble";
import TypingIndicator from "./TypingIndicator";
import Skeleton from "./Skeleton";

export default function MessageList({ chat, onReply, onEdit }) {
  const { currentUser } = useAuth();
  const { chatPrefs } = useUserChats();
  const { success, error: toastError } = useToast();
  const containerRef = useRef(null);
  const bottomRef = useRef(null);
  const [, forceTick] = useState(0);

  const { messages, rawDoc, loading } = useChatMessages(chat, currentUser?.uid, {
    onNewIncoming: (msg) => {
      if (isChatMuted(chatPrefs, chat.id)) return;
      ensureNotificationPermission().then(() => {
        showMessageNotification({
          title: chat.name || "New message",
          body: msg.text || "New message",
          icon: chat.photoURL || "/favicon.svg",
        });
      });
    },
  });

  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, chat?.id]);

  const typers = getActiveTypers(
    rawDoc?.typingBy,
    currentUser?.uid,
    rawDoc?.memberInfo,
  );

  const handleDelete = async (message) => {
    if (!confirm("Delete this message?")) return;
    try {
      await deleteMessage({ chat, message });
      success("Message deleted");
    } catch (err) {
      toastError(err.message);
    }
  };

  const handleReact = async (message, emoji) => {
    try {
      await toggleReaction({
        chat,
        message,
        emoji,
        uid: currentUser.uid,
      });
    } catch (err) {
      toastError(err.message);
    }
  };

  const handleCopy = async (message) => {
    try {
      await navigator.clipboard.writeText(message.text);
      success("Copied to clipboard");
    } catch {
      toastError("Couldn't copy.");
    }
  };

  const handleJumpTo = (messageId) => {
    const el = containerRef.current?.querySelector(`#msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("ring-2", "ring-brand/60", "rounded-2xl");
    setTimeout(
      () => el.classList.remove("ring-2", "ring-brand/60", "rounded-2xl"),
      1200,
    );
  };

  if (loading) {
    return (
      <div className="flex-1 overflow-y-auto thin-scroll bg-surface-subtle px-3 py-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className={`h-10 rounded-2xl ${i % 2 === 0 ? "w-2/3" : "w-1/2 self-end"}`}
            />
          ))}
        </div>
      </div>
    );
  }

  if (messages.length === 0 && typers.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-sm text-ink-faint">
          No messages yet. Be the first to say something.
        </p>
      </div>
    );
  }

  const sorted = [...messages].sort(
    (a, b) =>
      (toDate(a.date)?.getTime() ?? 0) - (toDate(b.date)?.getTime() ?? 0),
  );

  const isGroup = chat.type === "group";

  // Read-receipt logic — DM only: read iff the other party's lastReadBy is
  // newer than this message's date. We mark only the latest own message
  // to avoid clutter.
  const lastReadBy = rawDoc?.lastReadBy ?? {};
  const otherUid = !isGroup
    ? (chat.members || []).find((u) => u !== currentUser?.uid)
    : null;
  let lastOwnIdx = -1;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].senderId === currentUser?.uid && !sorted[i].deleted) {
      lastOwnIdx = i;
      break;
    }
  }

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto thin-scroll bg-surface-subtle px-4 py-5 sm:px-6"
    >
      <div className="mx-auto flex w-full flex-col gap-1.5">
        {sorted.map((m, idx) => {
          const prev = sorted[idx - 1];
          const next = sorted[idx + 1];
          const isOwn = m.senderId === currentUser?.uid;
          const sameSenderAsNext = next?.senderId === m.senderId;
          const sameSenderAsPrev = prev?.senderId === m.senderId;

          // Receipt for the latest own message in a DM.
          let receipt = null;
          if (!isGroup && isOwn && idx === lastOwnIdx && otherUid) {
            const theirRead = lastReadBy[otherUid];
            const msgMs = toDate(m.date)?.getTime() ?? 0;
            const readMs = toDate(theirRead)?.getTime() ?? 0;
            receipt = { state: readMs >= msgMs ? "read" : "delivered" };
          }

          return (
            <MessageBubble
              key={m.id ?? idx}
              message={m}
              isOwn={isOwn}
              showAvatar={!isOwn && !sameSenderAsNext}
              showSenderName={isGroup && !isOwn && !sameSenderAsPrev}
              senderPhoto={
                isOwn
                  ? currentUser?.photoURL
                  : chat.memberInfo?.[m.senderId]?.photoURL
              }
              senderName={
                m.senderName ||
                (isOwn ? currentUser?.displayName : chat.name)
              }
              currentUid={currentUser?.uid}
              receipt={receipt}
              onDelete={isOwn && !m.deleted ? handleDelete : null}
              onEdit={isOwn && !m.deleted ? onEdit : null}
              onReply={onReply}
              onReact={handleReact}
              onCopy={handleCopy}
              onJumpTo={handleJumpTo}
            />
          );
        })}

        {typers.length > 0 && (
          <div className="mt-2">
            <TypingIndicator
              users={typers}
              memberInfo={rawDoc?.memberInfo}
            />
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
