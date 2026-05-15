import { useEffect, useRef, useState } from "react";
import { Edit2, Image as ImageIcon, Loader, Lock, Send, X } from "react-feather";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useDraft } from "../hooks/useDraft";
import { useTypingPing } from "../hooks/useTyping";
import { getChatKey } from "../lib/chatKeys";
import { editMessage, sendEncryptedMessage } from "../services/chatService";
import { uploadChatImage } from "../services/uploadService";
import Avatar from "./Avatar";
import GifPicker from "./GifPicker";

export default function MessageInput({
  chat,
  replyTo,
  onClearReply,
  editing,
  onClearEdit,
}) {
  const { currentUser } = useAuth();
  const { error: toastError, success } = useToast();
  const [chatKey, setChatKey] = useState(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(null); // { name } | null
  const [gifAnchor, setGifAnchor] = useState(null);
  const fileRef = useRef(null);
  const gifRef = useRef(null);

  const draft = useDraft(chat?.id);
  const [editText, setEditText] = useState("");
  const isEditing = !!editing;
  const text = isEditing ? editText : draft.text;
  const setText = isEditing ? setEditText : draft.setText;

  const notifyTyping = useTypingPing(chat?.id, currentUser?.uid);

  useEffect(() => {
    if (editing) setEditText(editing.text ?? "");
    else setEditText("");
  }, [editing?.id]);

  // Resolve the chat key ONCE per chat (and per user). Do not depend on
  // `chat.wrappedKeys` — it's a fresh object reference on every chat-doc
  // update (typing pings, reactions, …) which would re-run this effect,
  // briefly nulling chatKey, which would disable the textarea and drop
  // in-flight keystrokes. The chat key itself doesn't change for the
  // lifetime of the chat for an existing member; the cache in lib/chatKeys
  // dedupes resolution anyway.
  useEffect(() => {
    let cancelled = false;
    if (!chat?.id || !currentUser?.uid) {
      setChatKey(null);
      return;
    }
    (async () => {
      const key = await getChatKey(chat.id, chat.wrappedKeys, currentUser.uid);
      if (!cancelled) setChatKey(key);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.id, currentUser?.uid]);

  const isLegacyPlaintext = chat && !chat.wrappedKeys;
  const canType = chatKey || isLegacyPlaintext;
  const disabled = sending || !text.trim() || (!chatKey && !isLegacyPlaintext);

  const handleSend = async () => {
    if (disabled || !currentUser || !chat) return;
    setSending(true);
    try {
      if (isLegacyPlaintext) {
        throw new Error(
          "This is a legacy unencrypted chat. Start a new chat with this friend to use end-to-end encryption.",
        );
      }
      if (isEditing) {
        await editMessage({ chat, message: editing, chatKey, newText: text });
        success("Message updated");
        onClearEdit?.();
      } else {
        await sendEncryptedMessage({
          chat,
          currentUser,
          chatKey,
          text,
          replyTo: replyTo
            ? {
                messageId: replyTo.id,
                senderId: replyTo.senderId,
                senderName: replyTo.senderName,
                snippet: replyTo.text,
              }
            : undefined,
        });
        draft.clear();
        onClearReply?.();
      }
    } catch (err) {
      toastError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    } else if (e.key === "Escape" && isEditing) {
      onClearEdit?.();
    }
  };

  const handleChange = (e) => {
    setText(e.target.value);
    if (!isEditing && e.target.value.trim()) notifyTyping();
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !chat || !currentUser || isEditing) return;
    setSending(true);
    setUploading({ name: file.name });
    try {
      const url = await uploadChatImage({
        chatId: chat.id,
        senderUid: currentUser.uid,
        file,
      });
      await sendEncryptedMessage({
        chat,
        currentUser,
        chatKey,
        text: "",
        imageUrl: url,
      });
    } catch (err) {
      toastError(err.message);
    } finally {
      setUploading(null);
      setSending(false);
    }
  };

  const handleGifPick = async (gif) => {
    if (!chat || !currentUser || isEditing) return;
    setSending(true);
    try {
      await sendEncryptedMessage({
        chat,
        currentUser,
        chatKey,
        text: "",
        gif: { url: gif.fullUrl || gif.previewUrl, w: gif.previewW, h: gif.previewH },
      });
    } catch (err) {
      toastError(err.message);
    } finally {
      setSending(false);
    }
  };

  const placeholder = isLegacyPlaintext
    ? "Legacy unencrypted chat (read-only)"
    : isEditing
      ? "Edit your message"
      : chatKey
        ? "Type a message"
        : "Decrypting chat key…";

  return (
    <div className="border-t border-line bg-surface px-3 py-3">
      {isEditing && (
        <div className="mx-auto mb-2 flex w-full items-start gap-2 rounded-xl border-l-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs animate-fade-in">
          <Edit2 size={14} className="mt-0.5 shrink-0 text-amber-700" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-amber-900">Editing message</p>
            <p className="text-amber-800">Press Esc to cancel.</p>
          </div>
          <button
            onClick={onClearEdit}
            className="rounded-full p-1 text-amber-800 hover:bg-amber-100"
            aria-label="Cancel edit"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {uploading && (
        <div className="mx-auto mb-2 flex w-full items-center gap-2 rounded-xl border border-line bg-surface-muted px-3 py-2 text-xs animate-fade-in">
          <Loader size={14} className="shrink-0 animate-spin text-brand" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">Uploading photo…</p>
            <p className="truncate text-ink-muted">{uploading.name}</p>
          </div>
        </div>
      )}

      {replyTo && !isEditing && (
        <div className="mx-auto mb-2 flex w-full items-start gap-2 rounded-xl border-l-2 border-brand bg-brand/5 px-3 py-2 text-xs animate-fade-in">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">
              Replying to {replyTo.senderName || "message"}
            </p>
            <p className="truncate text-ink-muted">{replyTo.text}</p>
          </div>
          <button
            onClick={onClearReply}
            className="rounded-full p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Cancel reply"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="mx-auto flex w-full items-end gap-2">
        <Avatar
          src={currentUser?.photoURL}
          name={currentUser?.displayName}
          size={32}
        />
        <div className="flex flex-1 items-end gap-1 rounded-2xl bg-surface-muted px-2 py-1.5">
          {/* Image attach */}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={!canType || sending || isEditing}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            title="Send photo"
            aria-label="Send photo"
          >
            <ImageIcon size={16} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleImagePick}
            className="hidden"
          />

          {/* GIF */}
          <button
            type="button"
            ref={gifRef}
            onClick={() => {
              if (!canType || sending || isEditing) return;
              setGifAnchor(gifRef.current?.getBoundingClientRect() ?? null);
            }}
            disabled={!canType || sending || isEditing}
            className="flex h-8 shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-bold tracking-wider text-ink-muted hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            title="Send GIF"
            aria-label="Send GIF"
          >
            GIF
          </button>

          <Lock size={14} className="mx-1 mb-2 shrink-0 text-ink-faint" />
          <textarea
            value={text}
            onChange={handleChange}
            onKeyDown={handleKey}
            placeholder={placeholder}
            rows={1}
            disabled={!canType}
            className="max-h-32 flex-1 resize-none bg-transparent py-1.5 text-base outline-none placeholder:text-ink-faint disabled:cursor-not-allowed"
          />
        </div>
        <button
          type="button"
          onClick={handleSend}
          disabled={disabled}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={isEditing ? "Save" : "Send"}
        >
          {isEditing ? <Edit2 size={16} /> : <Send size={16} />}
        </button>
      </div>

      <GifPicker
        anchorRect={gifAnchor}
        onPick={handleGifPick}
        onClose={() => setGifAnchor(null)}
      />
    </div>
  );
}
