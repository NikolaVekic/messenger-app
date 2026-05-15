import { signOut } from "firebase/auth";
import { LogOut } from "react-feather";
import { auth } from "../lib/firebase";
import { clearChatKeyCache } from "../lib/chatKeys";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import Avatar from "./Avatar";

export default function UserBar() {
  const { currentUser } = useAuth();
  const { closeChat } = useChatContext();

  const handleLogout = async () => {
    try {
      closeChat();
      clearChatKeyCache();
      await signOut(auth);
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  if (!currentUser) return null;

  return (
    <div className="flex items-center justify-between border-t border-line bg-surface-subtle px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar src={currentUser.photoURL} name={currentUser.displayName} size={32} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{currentUser.displayName || "Me"}</p>
          <p className="truncate text-[11px] text-ink-muted">{currentUser.email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleLogout}
        className="rounded-lg p-2 text-ink-muted hover:bg-surface-muted hover:text-ink"
        title="Sign out"
      >
        <LogOut size={16} />
      </button>
    </div>
  );
}
