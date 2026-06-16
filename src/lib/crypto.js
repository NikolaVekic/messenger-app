// Tiny crypto layer used for end-to-end encrypting chat messages.
//
//  - Each user has an RSA-OAEP 2048 keypair.
//      Public key  → users/{uid}.publicKey (SPKI, base64)
//      Private key → localStorage["mko:pk:{uid}"] (PKCS8, base64)
//
//  - Each chat has a unique AES-GCM 256 "chat key".
//      The chat key is encrypted (wrapped) with every member's public key
//      and stored at chats/{id}.wrappedKeys[uid] (base64).
//      The server (Firestore) never sees the chat key.
//
//  - Message text is AES-GCM encrypted with the chat key. We store the
//    ciphertext + iv on the message; the plaintext is decrypted in the
//    browser after unwrapping the chat key.
//
// Honest limitations:
//   * Private key in localStorage is vulnerable to XSS.
//   * No forward secrecy: a stolen chat key decrypts all past messages
//     in that chat.
//   * No multi-device key sync.
//   * No public-key verification; a malicious server could swap keys.

const subtle = globalThis.crypto?.subtle;

// ---------- base64 helpers ----------

const enc = new TextEncoder();
const dec = new TextDecoder();

export function bufToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function base64ToBuf(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

// ---------- RSA keypair (per user) ----------

async function generateRsaPair() {
  return subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["wrapKey", "unwrapKey", "encrypt", "decrypt"],
  );
}

async function exportPublic(key) {
  return bufToBase64(await subtle.exportKey("spki", key));
}

async function exportPrivate(key) {
  return bufToBase64(await subtle.exportKey("pkcs8", key));
}

export async function importPublicKey(b64) {
  return subtle.importKey(
    "spki",
    base64ToBuf(b64),
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["encrypt", "wrapKey"],
  );
}

export async function importPrivateKey(b64) {
  return subtle.importKey(
    "pkcs8",
    base64ToBuf(b64),
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["decrypt", "unwrapKey"],
  );
}

const LS_PRIV = (uid) => `mko:pk:${uid}`;

/**
 * Ensure the user has a keypair available in this browser.
 * Returns the public-key base64 string (caller stores it on users/{uid}).
 */
export async function ensureLocalKeyPair(uid) {
  if (!subtle) throw new Error("Web Crypto unavailable");
  const existing = localStorage.getItem(LS_PRIV(uid));
  if (existing) {
    // Re-derive public from private to keep things consistent.
    const priv = await importPrivateKey(existing);
    // SubtleCrypto can't directly export a public key from a private key,
    // so we keep the public key on the user doc as the source of truth.
    return { privateKey: priv, publicKeyB64: null };
  }
  const pair = await generateRsaPair();
  const [pubB64, privB64] = await Promise.all([
    exportPublic(pair.publicKey),
    exportPrivate(pair.privateKey),
  ]);
  localStorage.setItem(LS_PRIV(uid), privB64);
  return { privateKey: pair.privateKey, publicKeyB64: pubB64 };
}

export async function loadPrivateKey(uid) {
  const b64 = localStorage.getItem(LS_PRIV(uid));
  if (!b64) return null;
  return importPrivateKey(b64);
}

// ---------- chat (AES) key ----------

export async function generateChatKey() {
  return subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

export async function wrapChatKeyForPublic(chatKey, recipientPublicKey) {
  const wrapped = await subtle.wrapKey("raw", chatKey, recipientPublicKey, {
    name: "RSA-OAEP",
  });
  return bufToBase64(wrapped);
}

export async function unwrapChatKeyWithPrivate(wrappedB64, privateKey) {
  return subtle.unwrapKey(
    "raw",
    base64ToBuf(wrappedB64),
    privateKey,
    { name: "RSA-OAEP" },
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function privateKeyMatchesPublicKey(privateKey, publicKeyB64) {
  try {
    const publicKey = await importPublicKey(publicKeyB64);
    const probeKey = await generateChatKey();
    const wrapped = await wrapChatKeyForPublic(probeKey, publicKey);
    const unwrapped = await unwrapChatKeyWithPrivate(wrapped, privateKey);
    const [probeRaw, unwrappedRaw] = await Promise.all([
      subtle.exportKey("raw", probeKey),
      subtle.exportKey("raw", unwrapped),
    ]);
    const a = new Uint8Array(probeRaw);
    const b = new Uint8Array(unwrappedRaw);
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
  } catch {
    return false;
  }
}

// ---------- message text encryption ----------

export async function encryptText(plaintext, chatKey) {
  if (!plaintext) return { ciphertext: "", iv: "" };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt(
    { name: "AES-GCM", iv },
    chatKey,
    enc.encode(plaintext),
  );
  return { ciphertext: bufToBase64(ct), iv: bufToBase64(iv) };
}

export async function decryptText({ ciphertext, iv }, chatKey) {
  if (!ciphertext) return "";
  try {
    const pt = await subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBuf(iv) },
      chatKey,
      base64ToBuf(ciphertext),
    );
    return dec.decode(pt);
  } catch {
    return "[unable to decrypt]";
  }
}
