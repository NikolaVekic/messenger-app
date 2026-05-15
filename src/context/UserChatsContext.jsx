import { createContext, useContext } from "react";
import { useAuth } from "./AuthContext";
import { useUserChatsSubscription } from "../hooks/useUserChats";
import { useChatPrefs } from "../hooks/useChatPrefs";

const UserChatsContext = createContext(null);

/**
 * Mounted once inside AppLayout. Owns the single chat-list subscription
 * for the signed-in user and exposes:
 *   { chats, loading, unreadCount, chatPrefs }
 */
export function UserChatsProvider({ children }) {
  const { currentUser } = useAuth();
  const chatPrefs = useChatPrefs(currentUser?.uid);
  const subscription = useUserChatsSubscription(currentUser?.uid, chatPrefs);

  return (
    <UserChatsContext.Provider value={{ ...subscription, chatPrefs }}>
      {children}
    </UserChatsContext.Provider>
  );
}

export function useUserChats() {
  const ctx = useContext(UserChatsContext);
  if (!ctx)
    throw new Error("useUserChats must be used inside UserChatsProvider");
  return ctx;
}
