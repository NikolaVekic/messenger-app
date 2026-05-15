import { useCallback, useEffect, useState } from "react";
import { useChatContext } from "../context/ChatContext";
import { useAuth } from "../context/AuthContext";
import {
  UserChatsProvider,
  useUserChats,
} from "../context/UserChatsContext";
import { useKeyStatus } from "../hooks/useKeyStatus";
import { useMobileBack } from "../hooks/useMobileBack";
import { usePresenceHeartbeat } from "../hooks/usePresence";
import Sidebar from "../components/Sidebar";
import ChatWindow from "../components/ChatWindow";
import FriendsPage from "../pages/FriendsPage";
import SettingsPage from "../pages/SettingsPage";
import KeyRecoveryBlocker from "../components/KeyRecoveryBlocker";
import CommandPalette from "../components/CommandPalette";

export default function AppLayout() {
  const { currentUser } = useAuth();
  const keyStatus = useKeyStatus(currentUser);

  usePresenceHeartbeat(currentUser?.uid);

  const blockerActive =
    keyStatus.status === "needs-recovery" ||
    keyStatus.status === "needs-decision";

  return (
    <UserChatsProvider>
      <Inner />
      {blockerActive && (
        <KeyRecoveryBlocker
          status={keyStatus.status}
          user={currentUser}
          onResolved={keyStatus.refresh}
        />
      )}
    </UserChatsProvider>
  );
}

function Inner() {
  const { view, openView, selectedChatId, closeChat } = useChatContext();
  const { unreadCount } = useUserChats();
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Mobile system-back collapses us back to the chat list.
  const detailOpen =
    view !== "chats" || (view === "chats" && !!selectedChatId);
  const handleSystemBack = useCallback(() => {
    closeChat();
    openView("chats");
  }, [closeChat, openView]);
  useMobileBack(detailOpen, handleSystemBack);

  // Mobile system-back also closes the command palette.
  useMobileBack(paletteOpen, () => setPaletteOpen(false));

  // Tab-title unread counter.
  useEffect(() => {
    const base = "Messenger";
    document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base;
  }, [unreadCount]);

  // ⌘/Ctrl+K opens the palette.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const right =
    view === "friends" ? (
      <FriendsPage />
    ) : view === "settings" ? (
      <SettingsPage />
    ) : (
      <ChatWindow />
    );

  return (
    <>
      <div className="flex h-dvh w-screen items-stretch bg-surface-muted md:p-3 lg:p-4 animate-app-enter">
        <div className="relative flex h-full w-full overflow-hidden bg-surface md:rounded-2xl md:border md:border-line md:shadow-card">
          {/*
            On mobile, both panes are absolutely positioned over each
            other; we slide them with transform so the back navigation
            feels native. On md+ we revert to a flex layout where both
            are visible side-by-side.
          */}
          <Sidebar
            className={`absolute inset-0 z-10 flex transform transition-transform duration-300 ease-out md:relative md:inset-auto md:z-auto md:w-80 md:shrink-0 md:translate-x-0 md:transition-none lg:w-[22rem] xl:w-[24rem] ${
              detailOpen ? "-translate-x-full" : "translate-x-0"
            }`}
            onOpenPalette={() => setPaletteOpen(true)}
          />
          {/*
            Right pane. Block (not flex) so its single child <section>
            fills the width naturally — otherwise as a flex item it
            shrinks to its content's intrinsic size and leaves a huge
            dead area on desktop.
          */}
          <div
            className={`absolute inset-0 z-10 block transform transition-transform duration-300 ease-out md:relative md:inset-auto md:z-auto md:flex-1 md:translate-x-0 md:transition-none ${
              detailOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            {right}
          </div>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}
