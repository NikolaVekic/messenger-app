import { MessageCircle } from "react-feather";

export default function EmptyChat() {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-surface-subtle p-8 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface shadow-card">
        <MessageCircle size={26} className="text-brand" />
      </div>
      <h2 className="text-lg font-semibold">Your messages</h2>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">
        Pick a conversation from the sidebar — or search for someone to start a new one.
      </p>
    </div>
  );
}
