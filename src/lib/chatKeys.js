import {
  loadPrivateKey,
  unwrapChatKeyWithPrivate,
} from "./crypto";

// chatId -> Promise<CryptoKey | null>
const cache = new Map();

/**
 * Resolve the AES chat key for `chatId` from a chat doc's wrappedKeys map,
 * using the current user's private key. Cached per chatId.
 */
export function getChatKey(chatId, wrappedKeys, currentUid) {
  if (!chatId) return Promise.resolve(null);
  if (cache.has(chatId)) return cache.get(chatId);

  const wrapped = wrappedKeys?.[currentUid];
  if (!wrapped) return Promise.resolve(null);

  const promise = (async () => {
    const priv = await loadPrivateKey(currentUid);
    if (!priv) return null;
    try {
      return await unwrapChatKeyWithPrivate(wrapped, priv);
    } catch {
      return null;
    }
  })();

  cache.set(chatId, promise);
  return promise;
}

export function clearChatKeyCache() {
  cache.clear();
}

export function forgetChatKey(chatId) {
  cache.delete(chatId);
}
