import { useRef, useState } from "react";
import { Check, Copy, CornerUpLeft, Edit2, Smile, Trash2 } from "react-feather";
import Avatar from "./Avatar";
import EmojiReactionPicker from "./EmojiReactionPicker";
import { formatTime } from "../utils/format";

export default function MessageBubble({
  message,
  isOwn,
  showAvatar,
  showSenderName,
  senderPhoto,
  senderName,
  currentUid,
  receipt, // { state: "read" | "delivered" } | null
  onDelete,
  onEdit,
  onReply,
  onReact,
  onCopy,
  onJumpTo,
}) {
  const smileRef = useRef(null);
  const [pickerAnchor, setPickerAnchor] = useState(null);

  if (message.deleted) {
    return (
      <div className={`flex w-full ${isOwn ? "justify-end" : "justify-start"}`}>
        <div className="my-0.5 rounded-2xl bg-surface-muted px-3 py-1.5 text-[12px] italic text-ink-faint">
          Message deleted
        </div>
      </div>
    );
  }

  const togglePicker = () => {
    if (pickerAnchor) {
      setPickerAnchor(null);
      return;
    }
    if (smileRef.current) {
      setPickerAnchor(smileRef.current.getBoundingClientRect());
    }
  };

  const reactions = message.reactions ?? {};
  const reactionEntries = Object.entries(reactions);

  const ActionsRow = (
    <div className="relative flex items-center self-center opacity-0 transition group-hover:opacity-100">
      <button
        ref={smileRef}
        onClick={togglePicker}
        title="React"
        aria-label="React"
        className="rounded-full p-1 text-ink-faint transition hover:bg-surface-muted hover:text-ink"
      >
        <Smile size={14} />
      </button>
      <ActionButton
        icon={<CornerUpLeft size={14} />}
        label="Reply"
        onClick={() => onReply?.(message)}
      />
      <ActionButton
        icon={<Copy size={14} />}
        label="Copy"
        onClick={() => onCopy?.(message)}
      />
      {isOwn && onEdit && (
        <ActionButton
          icon={<Edit2 size={14} />}
          label="Edit"
          onClick={() => onEdit(message)}
        />
      )}
      {isOwn && onDelete && (
        <ActionButton
          icon={<Trash2 size={14} />}
          label="Delete"
          onClick={() => onDelete(message)}
          danger
        />
      )}
    </div>
  );

  return (
    <>
      <div
        id={`msg-${message.id}`}
        className={`group flex w-full items-end gap-2 ${
          isOwn ? "justify-end" : "justify-start"
        }`}
      >
        {!isOwn && (
          <div className="w-7 shrink-0">
            {showAvatar && (
              <Avatar src={senderPhoto} name={senderName} size={28} />
            )}
          </div>
        )}

        {isOwn && ActionsRow}

        <div
          className={`flex max-w-[min(70ch,75%)] flex-col ${
            isOwn ? "items-end" : "items-start"
          }`}
        >
          {showSenderName && !isOwn && (
            <span className="mb-0.5 px-2 text-[11px] font-medium text-ink-muted">
              {senderName}
            </span>
          )}

          {message.replyTo && (
            <button
              type="button"
              onClick={() => onJumpTo?.(message.replyTo.messageId)}
              className={`mb-1 max-w-full overflow-hidden rounded-xl border-l-2 px-2.5 py-1.5 text-left text-[11px] text-ink-muted transition hover:bg-surface-muted ${
                isOwn
                  ? "border-brand bg-brand/5"
                  : "border-line bg-surface-muted"
              }`}
              title="Jump to message"
            >
              <p className="truncate font-semibold text-ink">
                {message.replyTo.senderName || "Unknown"}
              </p>
              <p className="truncate">{message.replyTo.snippet}</p>
            </button>
          )}

          {message.imageUrl && (
            <a
              href={message.imageUrl}
              target="_blank"
              rel="noreferrer"
              className="block overflow-hidden rounded-2xl ring-1 ring-line transition hover:opacity-95"
            >
              <img
                src={message.imageUrl}
                alt=""
                className="max-h-80 max-w-full object-cover"
                loading="lazy"
              />
            </a>
          )}

          {message.gif?.url && (
            <div className="overflow-hidden rounded-2xl ring-1 ring-line">
              <img
                src={message.gif.url}
                alt={message.gif.title || "GIF"}
                className="max-h-72 max-w-full object-contain"
                style={{
                  width: message.gif.w ? `${message.gif.w}px` : undefined,
                  height: message.gif.h ? `${message.gif.h}px` : undefined,
                  maxWidth: "100%",
                }}
                loading="lazy"
              />
            </div>
          )}

          {message.text && (
            <div
              className={`mt-${message.imageUrl || message.gif ? 1 : 0} whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-base leading-snug shadow-bubble ${
                isOwn
                  ? "bg-brand text-white"
                  : "bg-surface text-ink ring-1 ring-line"
              }`}
            >
              {message.text}
            </div>
          )}

          {reactionEntries.length > 0 && (
            <div
              className={`mt-1 flex flex-wrap gap-1 ${
                isOwn ? "justify-end" : "justify-start"
              }`}
            >
              {reactionEntries.map(([emoji, uids]) => {
                const mine = uids?.includes(currentUid);
                return (
                  <button
                    key={emoji}
                    onClick={() => onReact?.(message, emoji)}
                    className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] animate-reaction-pop ${
                      mine
                        ? "bg-brand/15 text-brand ring-1 ring-brand/30"
                        : "bg-surface-muted text-ink ring-1 ring-line"
                    }`}
                    title={mine ? "Remove your reaction" : "Add your reaction"}
                  >
                    <span>{emoji}</span>
                    <span className="font-medium">{uids?.length || 0}</span>
                  </button>
                );
              })}
            </div>
          )}

          <span className="mt-1 flex items-center gap-1 px-2 text-[10px] text-ink-faint">
            {formatTime(message.date)}
            {message.editedAt && <span title="Edited">(edited)</span>}
            {isOwn && receipt && <ReceiptIndicator state={receipt.state} />}
          </span>
        </div>

        {!isOwn && ActionsRow}
      </div>

      {/* Picker is portaled to <body> so it can't be clipped by the
          chat container's overflow. Anchored to the smile button. */}
      <EmojiReactionPicker
        anchorRect={pickerAnchor}
        alignRight={isOwn}
        onPick={(e) => onReact?.(message, e)}
        onClose={() => setPickerAnchor(null)}
      />
    </>
  );
}

function ActionButton({ icon, label, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`rounded-full p-1 text-ink-faint transition hover:bg-surface-muted ${
        danger ? "hover:text-red-600" : "hover:text-ink"
      }`}
    >
      {icon}
    </button>
  );
}

function ReceiptIndicator({ state }) {
  if (state === "read") {
    return (
      <span
        className="ml-1 inline-flex items-center text-brand"
        title="Read"
      >
        <Check size={11} className="-mr-1.5" />
        <Check size={11} />
      </span>
    );
  }
  return (
    <span
      className="ml-1 inline-flex items-center text-ink-faint"
      title="Delivered"
    >
      <Check size={11} />
    </span>
  );
}
