import { useState } from "react";
import { ChevronLeft, Lock, Settings, Users } from "react-feather";
import { useAuth } from "../context/AuthContext";
import { usePresence } from "../hooks/usePresence";
import Avatar from "./Avatar";
import GroupSettingsModal from "./GroupSettingsModal";

export default function ChatHeader({ chat, onBack }) {
  const { currentUser } = useAuth();
  const [showSettings, setShowSettings] = useState(false);
  const encrypted = !!chat.wrappedKeys;
  const isGroup = chat.type === "group";

  // For DMs we show presence of the other participant.
  const otherUid = !isGroup
    ? (chat.members || []).find((u) => u !== currentUser?.uid)
    : null;
  const presence = usePresence(otherUid);

  let subtitle;
  if (isGroup) {
    subtitle = `${chat.members?.length ?? 0} members`;
  } else if (presence.online) {
    subtitle = presence.label;
  } else if (presence.lastActive) {
    subtitle = presence.label;
  } else {
    subtitle = encrypted ? "End-to-end encrypted" : "Direct message";
  }

  const HeaderIdentity = (
    <>
      <div className="relative">
        <Avatar src={chat.photoURL} name={chat.name} size={36} />
        {isGroup && (
          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-white">
            <Users size={10} />
          </span>
        )}
        {!isGroup && presence.online && (
          <span
            className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-surface"
            title="Online"
          />
        )}
      </div>
      <div className="min-w-0 flex-1 text-left">
        <p className="truncate text-sm font-semibold">{chat.name || "Chat"}</p>
        <p className="flex items-center gap-1 truncate text-[11px] text-ink-muted">
          {encrypted && <Lock size={10} />}
          {subtitle}
        </p>
      </div>
    </>
  );

  return (
    <>
      <header className="flex h-14 items-center gap-3 border-b border-line bg-surface px-3">
        {onBack && (
          <button
            onClick={onBack}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted md:hidden"
            aria-label="Back"
          >
            <ChevronLeft size={18} />
          </button>
        )}

        {isGroup ? (
          <button
            onClick={() => setShowSettings(true)}
            className="flex flex-1 items-center gap-3 rounded-lg p-1 -m-1 text-left hover:bg-surface-muted"
            title="Group info"
          >
            {HeaderIdentity}
          </button>
        ) : (
          <div className="flex flex-1 items-center gap-3">{HeaderIdentity}</div>
        )}

        {isGroup && (
          <button
            onClick={() => setShowSettings(true)}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="Group info"
          >
            <Settings size={16} />
          </button>
        )}
      </header>

      {isGroup && (
        <GroupSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          chat={chat}
        />
      )}
    </>
  );
}
