import { useMemo, useState } from "react";
import { Check } from "react-feather";
import Modal from "./Modal";
import Avatar from "./Avatar";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { useFriends } from "../hooks/useFriends";
import { useMobileBack } from "../hooks/useMobileBack";
import { createGroupChat } from "../services/chatService";
import { getUserById } from "../services/userService";

export default function NewGroupModal({ open, onClose }) {
  const { currentUser } = useAuth();
  const { openChat } = useChatContext();
  const { friends } = useFriends(currentUser?.uid);

  const [picked, setPicked] = useState({});
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const selectedCount = useMemo(
    () => Object.values(picked).filter(Boolean).length,
    [picked],
  );

  const toggle = (uid) => setPicked((p) => ({ ...p, [uid]: !p[uid] }));

  const reset = () => {
    setPicked({});
    setName("");
    setErr("");
  };

  // Mobile system-back closes the modal.
  useMobileBack(open, () => {
    reset();
    onClose?.();
  });

  const handleCreate = async () => {
    setErr("");
    if (selectedCount === 0) return;
    setBusy(true);
    try {
      const selectedFriends = friends.filter((f) => picked[f.uid]);
      // Each friend needs their publicKey — fetch fresh.
      const enriched = await Promise.all(
        selectedFriends.map(async (f) => {
          const profile = await getUserById(f.uid);
          return {
            uid: f.uid,
            displayName: profile?.displayName ?? f.displayName,
            photoURL: profile?.photoURL ?? f.photoURL,
            publicKey: profile?.publicKey,
          };
        }),
      );
      const chatId = await createGroupChat(currentUser, enriched, name);
      reset();
      onClose?.();
      openChat(chatId);
    } catch (e) {
      setErr(e.message || "Could not create group.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose?.();
      }}
      title="Create group chat"
      footer={
        <>
          <button
            onClick={() => {
              reset();
              onClose?.();
            }}
            className="rounded-lg px-3 py-1.5 text-sm text-ink-muted hover:bg-surface-muted"
            disabled={busy}
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={busy || selectedCount === 0}
            className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
          >
            {busy
              ? "Creating…"
              : selectedCount > 0
                ? `Create with ${selectedCount}`
                : "Create"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">
            Group name (optional)
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Weekend crew"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
        </label>

        <div>
          <p className="mb-2 text-xs font-medium text-ink-muted">
            Pick from your friends
          </p>
          {friends.length === 0 ? (
            <p className="rounded-lg bg-surface-muted px-3 py-4 text-center text-sm text-ink-muted">
              You don't have any friends yet. Add some in the Friends tab.
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto thin-scroll">
              {friends.map((f) => {
                const on = !!picked[f.uid];
                return (
                  <li key={f.uid}>
                    <button
                      type="button"
                      onClick={() => toggle(f.uid)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted"
                    >
                      <Avatar
                        src={f.photoURL}
                        name={f.displayName}
                        size={36}
                      />
                      <span className="flex-1 truncate text-sm">
                        {f.displayName}
                      </span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          on
                            ? "border-brand bg-brand text-white"
                            : "border-line"
                        }`}
                      >
                        {on && <Check size={12} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {err && <p className="text-xs text-red-700">{err}</p>}
      </div>
    </Modal>
  );
}
