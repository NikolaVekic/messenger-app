import { useMemo, useRef, useState } from "react";
import {
  Check,
  Edit2,
  LogOut,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  X,
} from "react-feather";
import Modal from "./Modal";
import Avatar from "./Avatar";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { useToast } from "../context/ToastContext";
import { useFriends } from "../hooks/useFriends";
import { useMobileBack } from "../hooks/useMobileBack";
import {
  addGroupMember,
  deleteGroup,
  leaveGroup,
  removeGroupMember,
  renameGroup,
  updateGroupPhoto,
} from "../services/chatService";
import { PRESET_AVATARS } from "../utils/avatars";
import { fileToAvatarDataUrl } from "../utils/image";

export default function GroupSettingsModal({ open, onClose, chat }) {
  const { currentUser } = useAuth();
  const { closeChat } = useChatContext();
  const { success } = useToast();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState("main"); // "main" | "photo" | "add"

  if (!chat || chat.type !== "group") return null;

  // Legacy groups (created before we tracked `createdBy`) have no recorded
  // creator. Treat every member of a legacy group as an admin so the group
  // can still be managed; new groups stay creator-only.
  const isCreator = !chat.createdBy || chat.createdBy === currentUser?.uid;

  const wrap = async (fn) => {
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(e.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    setMode("main");
    setErr("");
    onClose?.();
  };

  // Mobile system-back closes the modal. If we're in a sub-panel
  // (photo / add member), back goes to the main panel first.
  useMobileBack(open, () => {
    if (mode !== "main") setMode("main");
    else handleClose();
  });

  return (
    <Modal open={open} onClose={handleClose} title="Group info">
      {mode === "main" && (
        <MainPanel
          chat={chat}
          currentUser={currentUser}
          isCreator={isCreator}
          busy={busy}
          err={err}
          onChangePhoto={() => setMode("photo")}
          onAddMember={() => setMode("add")}
          onRename={(name) => wrap(() => renameGroup(chat, name))}
          onRemove={(uid) =>
            wrap(async () => {
              if (!confirm("Remove this member from the group?")) return;
              await removeGroupMember(chat, uid);
            })
          }
          onLeave={() =>
            wrap(async () => {
              if (!confirm("Leave this group?")) return;
              await leaveGroup(chat, currentUser);
              success("You left the group");
              closeChat();
              handleClose();
            })
          }
          onDelete={() =>
            wrap(async () => {
              if (
                !confirm(
                  "Delete this group for everyone? This can't be undone.",
                )
              )
                return;
              await deleteGroup(chat);
              success("Group deleted");
              closeChat();
              handleClose();
            })
          }
        />
      )}

      {mode === "photo" && (
        <PhotoPanel
          chat={chat}
          busy={busy}
          onBack={() => setMode("main")}
          onPick={(url) =>
            wrap(async () => {
              await updateGroupPhoto(chat, url);
              setMode("main");
            })
          }
        />
      )}

      {mode === "add" && (
        <AddMemberPanel
          chat={chat}
          currentUser={currentUser}
          busy={busy}
          onBack={() => setMode("main")}
          onAdd={(friend) =>
            wrap(async () => {
              await addGroupMember(chat, friend, currentUser);
              setMode("main");
            })
          }
        />
      )}
    </Modal>
  );
}

// ---------- panels ----------

function MainPanel({
  chat,
  currentUser,
  isCreator,
  busy,
  err,
  onChangePhoto,
  onAddMember,
  onRename,
  onRemove,
  onLeave,
  onDelete,
}) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(chat.name);

  const members = useMemo(() => {
    return (chat.members ?? []).map((uid) => {
      const info = chat.memberInfo?.[uid] || {};
      return {
        uid,
        displayName: info.displayName ?? "",
        photoURL: info.photoURL ?? "",
      };
    });
  }, [chat]);

  const saveName = async () => {
    if (!nameDraft.trim() || nameDraft.trim() === chat.name) {
      setEditingName(false);
      setNameDraft(chat.name);
      return;
    }
    await onRename(nameDraft.trim());
    setEditingName(false);
  };

  return (
    <div className="space-y-5">
      {/* Photo + name */}
      <div className="flex items-center gap-4">
        <button
          onClick={onChangePhoto}
          className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full ring-1 ring-line"
          title="Change group photo"
          disabled={busy}
        >
          <Avatar
            src={chat.photoURL}
            name={chat.name}
            size={64}
            className="!h-16 !w-16"
          />
          <span className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/40 to-transparent pb-1 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100 hover:opacity-100">
            Edit
          </span>
        </button>

        <div className="min-w-0 flex-1">
          {editingName ? (
            <div className="flex items-center gap-2">
              <input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveName()}
                autoFocus
                className="w-full rounded-lg border border-line bg-surface px-2 py-1 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              <button
                onClick={saveName}
                className="rounded-lg bg-brand p-1.5 text-white hover:bg-brand-hover"
                title="Save"
              >
                <Check size={14} />
              </button>
              <button
                onClick={() => {
                  setEditingName(false);
                  setNameDraft(chat.name);
                }}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
                title="Cancel"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="truncate text-base font-semibold">{chat.name}</p>
              {isCreator && (
                <button
                  onClick={() => setEditingName(true)}
                  className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                  title="Rename group"
                >
                  <Edit2 size={12} />
                </button>
              )}
            </div>
          )}
          <p className="text-xs text-ink-muted">
            {members.length} members · End-to-end encrypted
          </p>
        </div>
      </div>

      {/* Members */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Members
          </h3>
          {isCreator && (
            <button
              onClick={onAddMember}
              disabled={busy}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand hover:bg-brand/5"
            >
              <UserPlus size={12} />
              Add
            </button>
          )}
        </div>
        <ul className="max-h-56 overflow-y-auto thin-scroll rounded-lg border border-line">
          {members.map((m) => {
            const isYou = m.uid === currentUser.uid;
            const isOwner = m.uid === chat.createdBy;
            const canRemove = isCreator && !isYou;
            return (
              <li
                key={m.uid}
                className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0"
              >
                <Avatar src={m.photoURL} name={m.displayName} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {m.displayName || "Unknown"}
                    {isYou && (
                      <span className="ml-1 text-xs text-ink-muted">(you)</span>
                    )}
                  </p>
                  {isOwner && (
                    <p className="text-[10px] font-medium uppercase tracking-wider text-ink-faint">
                      Creator
                    </p>
                  )}
                </div>
                {canRemove && (
                  <button
                    onClick={() => onRemove(m.uid)}
                    disabled={busy}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-red-600"
                    title="Remove from group"
                  >
                    <UserMinus size={14} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {err && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {err}
        </p>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <button
          onClick={onLeave}
          disabled={busy}
          className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
        >
          <LogOut size={14} />
          Leave group
        </button>
        {isCreator && (
          <button
            onClick={onDelete}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 size={14} />
            Delete group
          </button>
        )}
      </div>
    </div>
  );
}

function PhotoPanel({ chat, busy, onBack, onPick }) {
  const fileRef = useRef(null);
  const [uploadErr, setUploadErr] = useState("");

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadErr("");
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      await onPick(dataUrl);
    } catch (err) {
      setUploadErr(err.message || "Could not use that image.");
    }
  };

  return (
    <div className="space-y-4">
      <BackButton onClick={onBack} label="Group info" />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Pick a preset or upload your own. Everyone in the group can change this.
        </p>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
        >
          <Upload size={14} />
          Upload
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleUpload}
        />
      </div>
      <div className="grid grid-cols-5 gap-3">
        {PRESET_AVATARS.map((url) => {
          const active = chat.photoURL === url;
          return (
            <button
              key={url}
              onClick={() => onPick(url)}
              disabled={busy}
              className={`relative aspect-square overflow-hidden rounded-full ring-2 transition ${
                active ? "ring-brand" : "ring-transparent hover:ring-line"
              } ${busy ? "opacity-50" : ""}`}
            >
              <img src={url} alt="" className="h-full w-full object-cover" />
              {active && (
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white">
                  <Check size={12} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {uploadErr && <p className="text-xs text-red-700">{uploadErr}</p>}
    </div>
  );
}

function AddMemberPanel({ chat, currentUser, busy, onBack, onAdd }) {
  const { friends, loading } = useFriends(currentUser?.uid);
  const existing = new Set(chat.members ?? []);
  const candidates = friends.filter((f) => !existing.has(f.uid));

  return (
    <div className="space-y-3">
      <BackButton onClick={onBack} label="Group info" />
      <p className="text-xs text-ink-muted">
        Add a friend to this group. They'll be able to read past messages too.
      </p>
      {loading ? (
        <p className="text-sm text-ink-faint">Loading…</p>
      ) : candidates.length === 0 ? (
        <p className="rounded-lg bg-surface-muted px-3 py-4 text-center text-sm text-ink-muted">
          Everyone you're friends with is already in this group.
        </p>
      ) : (
        <ul className="max-h-72 overflow-y-auto thin-scroll">
          {candidates.map((f) => (
            <li key={f.uid}>
              <button
                onClick={() => onAdd(f)}
                disabled={busy}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted disabled:opacity-50"
              >
                <Avatar src={f.photoURL} name={f.displayName} size={36} />
                <span className="flex-1 truncate text-sm">{f.displayName}</span>
                <span className="rounded-lg bg-brand px-2 py-1 text-xs font-medium text-white">
                  Add
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BackButton({ onClick, label }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
    >
      ← {label}
    </button>
  );
}
