import Avatar from "./Avatar";

export default function TypingIndicator({ users = [], memberInfo = {} }) {
  if (!users.length) return null;
  const label =
    users.length === 1
      ? `${users[0].displayName} is typing`
      : users.length === 2
        ? `${users[0].displayName} and ${users[1].displayName} are typing`
        : `${users.length} people are typing`;

  return (
    <div className="flex w-full items-end gap-2 animate-fade-in">
      <div className="w-7 shrink-0">
        <Avatar
          src={memberInfo[users[0].uid]?.photoURL}
          name={users[0].displayName}
          size={28}
        />
      </div>
      <div className="flex flex-col items-start">
        <div className="flex items-center gap-1.5 rounded-2xl bg-surface px-3 py-2.5 ring-1 ring-line">
          <Dot delay="0ms" />
          <Dot delay="160ms" />
          <Dot delay="320ms" />
        </div>
        <span className="mt-1 px-2 text-[10px] text-ink-faint">{label}</span>
      </div>
    </div>
  );
}

function Dot({ delay }) {
  return (
    <span
      className="inline-block h-1.5 w-1.5 rounded-full bg-ink-muted animate-typing-dot"
      style={{ animationDelay: delay }}
    />
  );
}
