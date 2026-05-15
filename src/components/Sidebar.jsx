import { useState } from "react";
import {
  MessageSquare,
  Plus,
  Search as SearchIcon,
  Settings,
  Users,
} from "react-feather";
import ChatList from "./ChatList";
import UserBar from "./UserBar";
import NewGroupModal from "./NewGroupModal";
import Logo from "./Logo";
import { useChatContext } from "../context/ChatContext";
import { useFriendRequests } from "../hooks/useFriends";
import { useAuth } from "../context/AuthContext";

export default function Sidebar({ className = "", onOpenPalette }) {
  const { view, openView } = useChatContext();
  const { currentUser } = useAuth();
  const { incoming } = useFriendRequests(currentUser?.uid);
  const [showNewGroup, setShowNewGroup] = useState(false);

  return (
    <aside
      className={`flex h-full flex-col border-r border-line bg-surface ${className}`}
    >
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <Logo size={22} />
          <h1 className="text-base font-semibold tracking-tight">Messenger</h1>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onOpenPalette}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="Quick switch (⌘K)"
          >
            <SearchIcon size={16} />
          </button>
          <button
            onClick={() => setShowNewGroup(true)}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="Create group chat"
          >
            <Plus size={18} />
          </button>
        </div>
      </div>

      <nav className="flex gap-1 border-b border-line px-3 pb-2">
        <NavTab
          active={view === "chats"}
          onClick={() => openView("chats")}
          icon={<MessageSquare size={14} />}
          label="Chats"
        />
        <NavTab
          active={view === "friends"}
          onClick={() => openView("friends")}
          icon={<Users size={14} />}
          label="Friends"
          badge={incoming.length || null}
        />
        <NavTab
          active={view === "settings"}
          onClick={() => openView("settings")}
          icon={<Settings size={14} />}
          label="Settings"
        />
      </nav>

      <ChatList />
      <UserBar />

      <NewGroupModal
        open={showNewGroup}
        onClose={() => setShowNewGroup(false)}
      />
    </aside>
  );
}

function NavTab({ active, onClick, icon, label, badge }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
        active
          ? "bg-surface-muted text-ink"
          : "text-ink-muted hover:bg-surface-muted hover:text-ink"
      }`}
    >
      {icon}
      <span>{label}</span>
      {badge ? (
        <span className="rounded-full bg-brand px-1.5 text-[10px] font-semibold text-white">
          {badge}
        </span>
      ) : null}
    </button>
  );
}
