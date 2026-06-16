import { useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  MessageSquare,
  Search as SearchIcon,
  Slash,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from "react-feather";
import Avatar from "../components/Avatar";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { useToast } from "../context/ToastContext";
import { useBlocks, useFriendRequests, useFriends } from "../hooks/useFriends";
import { usePresence } from "../hooks/usePresence";
import {
  acceptFriendRequest,
  blockUser,
  cancelFriendRequest,
  declineFriendRequest,
  removeFriend,
  sendFriendRequest,
  unblockUser,
} from "../services/friendService";
import { searchUsersByName } from "../services/userService";
import { openOrCreateDirectChat } from "../services/chatService";

export default function FriendsPage() {
  const { currentUser } = useAuth();
  const { openChat, openView, closeChat } = useChatContext();
  const { success, error: toastError } = useToast();

  const goBack = () => {
    closeChat();
    openView("chats");
  };
  const { friends, loading } = useFriends(currentUser?.uid);
  const { incoming, outgoing } = useFriendRequests(currentUser?.uid);
  const blocks = useBlocks(currentUser?.uid);

  const [tab, setTab] = useState("friends"); // friends | requests | add | blocked

  const handleMessage = async (friend) => {
    try {
      const chatId = await openOrCreateDirectChat(currentUser, friend.uid);
      openChat(chatId);
    } catch (err) {
      toastError(err.message);
    }
  };

  const handleRemove = async (friend) => {
    if (!confirm(`Remove ${friend.displayName} from your friends?`)) return;
    try {
      await removeFriend(friend.id);
      success(`Removed ${friend.displayName}`);
    } catch (err) {
      toastError(err.message);
    }
  };

  const handleBlock = async (friend) => {
    if (
      !confirm(
        `Block ${friend.displayName}? They won't be able to friend or message you, and your existing chat will be inaccessible to them via DM.`,
      )
    )
      return;
    try {
      await blockUser(currentUser, friend);
      success(`Blocked ${friend.displayName}`);
    } catch (err) {
      toastError(err.message);
    }
  };

  return (
    <section className="flex h-full flex-col bg-surface">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-5 py-4">
        <button
          onClick={goBack}
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted md:hidden"
          aria-label="Back"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold">Friends</h1>
          <p className="truncate text-xs text-ink-muted">
            Add people you want to chat with. You can only message friends.
          </p>
        </div>
      </header>

      <div className="flex w-full overflow-x-auto thin-scroll border-b border-line bg-surface-subtle px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-3">
        <Tab active={tab === "friends"} onClick={() => setTab("friends")}>
          <span className="hidden sm:inline">All friends</span>
          <span className="sm:hidden">All</span>
          {friends.length ? (
            <span className="ml-1 text-ink-faint">({friends.length})</span>
          ) : null}
        </Tab>
        <Tab active={tab === "requests"} onClick={() => setTab("requests")}>
          Requests
          {incoming.length > 0 && (
            <span className="ml-1.5 rounded-full bg-brand px-1.5 text-[10px] font-semibold text-white">
              {incoming.length}
            </span>
          )}
        </Tab>
        <Tab active={tab === "add"} onClick={() => setTab("add")}>
          <span className="hidden sm:inline">Add friend</span>
          <span className="sm:hidden">Add</span>
        </Tab>
        <Tab active={tab === "blocked"} onClick={() => setTab("blocked")}>
          Blocked
          {blocks.length ? (
            <span className="ml-1 text-ink-faint">({blocks.length})</span>
          ) : null}
        </Tab>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-5">
        <div className="mx-auto w-full max-w-2xl">
          {tab === "friends" && (
            <FriendsList
              friends={friends}
              loading={loading}
              onMessage={handleMessage}
              onRemove={handleRemove}
              onBlock={handleBlock}
            />
          )}
          {tab === "requests" && (
            <Requests incoming={incoming} outgoing={outgoing} />
          )}
          {tab === "add" && <AddFriendTab blocks={blocks} />}
          {tab === "blocked" && <BlockedList blocks={blocks} />}
        </div>
      </div>
    </section>
  );
}

function Tab({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`relative px-3 py-3 text-sm font-medium transition ${
        active ? "text-ink" : "text-ink-muted hover:text-ink"
      }`}
    >
      {children}
      {active && (
        <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-brand" />
      )}
    </button>
  );
}

function FriendRow({ friend, onMessage, onRemove, onBlock }) {
  const presence = usePresence(friend.uid);
  return (
    <li className="flex items-center gap-2 rounded-xl border border-line bg-surface px-2 py-2 sm:gap-3 sm:px-3">
      <div className="relative shrink-0">
        <Avatar src={friend.photoURL} name={friend.displayName} size={40} />
        {presence.online && (
          <span
            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-surface"
            title="Online"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{friend.displayName}</p>
        <p className="truncate text-[11px] text-ink-muted">{presence.label}</p>
      </div>
      <button
        onClick={() => onMessage(friend)}
        className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-2 py-1.5 text-xs font-medium text-white hover:bg-brand-hover sm:px-3"
        title="Message"
      >
        <MessageSquare size={14} />
        <span className="hidden sm:inline">Message</span>
      </button>
      <button
        onClick={() => onRemove(friend)}
        className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-red-600"
        title="Remove friend"
      >
        <UserMinus size={16} />
      </button>
      <button
        onClick={() => onBlock(friend)}
        className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-red-600"
        title="Block user"
      >
        <Slash size={16} />
      </button>
    </li>
  );
}

function FriendsList({ friends, loading, onMessage, onRemove, onBlock }) {
  if (loading) return <p className="text-sm text-ink-faint">Loading…</p>;
  if (friends.length === 0) {
    return (
      <EmptyState
        title="No friends yet"
        body="Use the Add friend tab to send a request."
      />
    );
  }
  return (
    <ul className="space-y-2">
      {friends.map((f) => (
        <FriendRow
          key={f.id}
          friend={f}
          onMessage={onMessage}
          onRemove={onRemove}
          onBlock={onBlock}
        />
      ))}
    </ul>
  );
}

function Requests({ incoming, outgoing }) {
  const { success, error: toastError } = useToast();
  const handleAccept = async (r) => {
    try {
      await acceptFriendRequest(r);
      success("Friend added");
    } catch (err) {
      toastError(err.message);
    }
  };
  const handleDecline = async (r) => {
    try {
      await declineFriendRequest(r);
    } catch (err) {
      toastError(err.message);
    }
  };
  const handleCancel = async (r) => {
    try {
      await cancelFriendRequest(r);
    } catch (err) {
      toastError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Incoming ({incoming.length})
        </h2>
        {incoming.length === 0 ? (
          <p className="text-sm text-ink-faint">No incoming requests.</p>
        ) : (
          <ul className="space-y-2">
            {incoming.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2"
              >
                <Avatar
                  src={r.fromInfo?.photoURL}
                  name={r.fromInfo?.displayName}
                  size={40}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {r.fromInfo?.displayName || "Unknown"}
                  </p>
                  <p className="text-xs text-ink-muted">wants to be friends</p>
                </div>
                <button
                  onClick={() => handleAccept(r)}
                  className="rounded-lg bg-brand p-2 text-white hover:bg-brand-hover"
                  title="Accept"
                >
                  <Check size={16} />
                </button>
                <button
                  onClick={() => handleDecline(r)}
                  className="rounded-lg p-2 text-ink-muted hover:bg-surface-muted hover:text-red-600"
                  title="Decline"
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Outgoing ({outgoing.length})
        </h2>
        {outgoing.length === 0 ? (
          <p className="text-sm text-ink-faint">No pending sent requests.</p>
        ) : (
          <ul className="space-y-2">
            {outgoing.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2"
              >
                <Avatar
                  src={r.toInfo?.photoURL}
                  name={r.toInfo?.displayName}
                  size={40}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {r.toInfo?.displayName || "Unknown"}
                  </p>
                  <p className="text-xs text-ink-muted">pending</p>
                </div>
                <button
                  onClick={() => handleCancel(r)}
                  className="rounded-lg p-2 text-ink-muted hover:bg-surface-muted hover:text-red-600"
                  title="Cancel request"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AddFriendTab({ blocks }) {
  const { currentUser } = useAuth();
  const { success, error: toastError } = useToast();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sentTo, setSentTo] = useState(new Set());

  const blockedSet = new Set(blocks.map((b) => b.blocked));

  // Live search: debounce keystrokes by 250 ms, then run a prefix
  // query. Each request is "raced" — if the user types faster than
  // Firestore responds, only the most recent result wins.
  useEffect(() => {
    const q = term.trim();
    if (!q) {
      setResults([]);
      setErr("");
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const list = (await searchUsersByName(q)).filter(
          (u) => u.uid !== currentUser?.uid && !blockedSet.has(u.uid),
        );
        if (cancelled) return;
        setResults(list);
        setErr(list.length === 0 ? "No matches." : "");
      } catch (e) {
        if (cancelled) return;
        setErr(e.message);
        setResults([]);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, currentUser?.uid]);

  const handleSend = async (target) => {
    try {
      await sendFriendRequest(currentUser, target);
      setSentTo((s) => new Set([...s, target.uid]));
      success(`Request sent to ${target.displayName}`);
    } catch (e) {
      toastError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
        <SearchIcon size={16} className="text-ink-faint" />
        <input
          type="text"
          autoFocus
          placeholder="Start typing a name…"
          className="w-full bg-transparent text-sm outline-none placeholder:text-ink-faint"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        {term && (
          <button
            type="button"
            onClick={() => setTerm("")}
            className="rounded p-0.5 text-ink-muted hover:bg-surface-muted"
            aria-label="Clear"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {term.trim() && busy && results.length === 0 && (
        <p className="text-xs text-ink-faint">Searching…</p>
      )}
      {!busy && err && <p className="text-xs text-ink-muted">{err}</p>}

      <ul className="space-y-2">
        {results.map((u) => {
          const sent = sentTo.has(u.uid);
          return (
            <li
              key={u.uid}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2"
            >
              <Avatar src={u.photoURL} name={u.displayName} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {u.displayName}
                </p>
              </div>
              <button
                onClick={() => handleSend(u)}
                disabled={sent}
                className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <UserPlus size={14} />
                {sent ? "Request sent" : "Add friend"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BlockedList({ blocks }) {
  const { currentUser } = useAuth();
  const { success, error: toastError } = useToast();

  const handleUnblock = async (b) => {
    if (!confirm(`Unblock ${b.blockedInfo?.displayName || "this user"}?`))
      return;
    try {
      await unblockUser(currentUser.uid, b.blocked);
      success("Unblocked");
    } catch (e) {
      toastError(e.message);
    }
  };

  if (blocks.length === 0) {
    return (
      <EmptyState
        title="No blocked users"
        body="Block someone from the Friends tab to add them here."
      />
    );
  }

  return (
    <ul className="space-y-2">
      {blocks.map((b) => (
        <li
          key={b.id}
          className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2"
        >
          <Avatar
            src={b.blockedInfo?.photoURL}
            name={b.blockedInfo?.displayName}
            size={40}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {b.blockedInfo?.displayName || "Unknown"}
            </p>
            <p className="text-xs text-ink-muted">Blocked</p>
          </div>
          <button
            onClick={() => handleUnblock(b)}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium hover:bg-surface-muted"
          >
            Unblock
          </button>
        </li>
      ))}
    </ul>
  );
}

function EmptyState({ title, body }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface-subtle p-10 text-center">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-ink-muted">{body}</p>
    </div>
  );
}
