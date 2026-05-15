import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { listenChatDoc, chatDocToDescriptor } from "../services/chatService";
import ChatHeader from "./ChatHeader";
import MessageList from "./MessageList";
import MessageInput from "./MessageInput";
import EmptyChat from "./EmptyChat";

export default function ChatWindow({ className = "" }) {
  const { currentUser } = useAuth();
  const { selectedChatId, closeChat } = useChatContext();
  const [chat, setChat] = useState(null);
  const [missing, setMissing] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    setReplyTo(null);
    setEditing(null);
    if (!selectedChatId || !currentUser?.uid) {
      setChat(null);
      setMissing(false);
      return;
    }
    const unsub = listenChatDoc(selectedChatId, (doc) => {
      if (!doc) {
        setChat(null);
        setMissing(true);
        return;
      }
      setMissing(false);
      // Augment descriptor with memberInfo so MessageList can look up
      // sender photos in groups without an extra listener.
      const descriptor = chatDocToDescriptor(doc, currentUser.uid);
      setChat({ ...descriptor, memberInfo: doc.memberInfo ?? {} });
    });
    return unsub;
  }, [selectedChatId, currentUser?.uid]);

  if (!selectedChatId) {
    return (
      <section className={`flex h-full ${className}`}>
        <EmptyChat />
      </section>
    );
  }

  if (missing) {
    return (
      <section
        className={`flex h-full flex-col items-center justify-center bg-surface-subtle ${className}`}
      >
        <p className="text-sm text-ink-muted">This chat no longer exists.</p>
      </section>
    );
  }

  if (!chat) {
    return (
      <section
        className={`flex h-full items-center justify-center bg-surface-subtle ${className}`}
      >
        <p className="text-sm text-ink-faint">Loading chat…</p>
      </section>
    );
  }

  return (
    <section className={`flex h-full flex-col bg-surface ${className}`}>
      <ChatHeader chat={chat} onBack={closeChat} />
      <MessageList
        chat={chat}
        onReply={(m) => {
          setEditing(null);
          setReplyTo(m);
        }}
        onEdit={(m) => {
          setReplyTo(null);
          setEditing(m);
        }}
      />
      <MessageInput
        chat={chat}
        replyTo={replyTo}
        onClearReply={() => setReplyTo(null)}
        editing={editing}
        onClearEdit={() => setEditing(null)}
      />
    </section>
  );
}
