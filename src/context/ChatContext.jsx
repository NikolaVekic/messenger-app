import { createContext, useCallback, useContext, useState } from "react";

const ChatContext = createContext(null);

/**
 * Holds:
 *   - view: "chats" | "friends" | "settings"
 *   - selectedChatId: string | null  (the chat currently open in /chats view)
 */
export function ChatProvider({ children }) {
  const [view, setView] = useState("chats");
  const [selectedChatId, setSelectedChatId] = useState(null);

  const openView = useCallback((next) => setView(next), []);

  const openChat = useCallback((chatId) => {
    setSelectedChatId(chatId ?? null);
    setView("chats");
  }, []);

  const closeChat = useCallback(() => setSelectedChatId(null), []);

  return (
    <ChatContext.Provider
      value={{ view, openView, selectedChatId, openChat, closeChat }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChatContext() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChatContext must be used inside ChatProvider");
  return ctx;
}
