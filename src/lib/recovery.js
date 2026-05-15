// Recovery codes for the user's private key.
//
// The flow:
//   1. Generate a random 24-char base32 code (120 bits of entropy).
//   2. Derive a symmetric key from the code with PBKDF2-SHA256 + random salt.
//   3. AES-GCM-encrypt the user's RSA private key (PKCS#8) with that key.
//   4. Store the bundle { algo, iterations, salt, iv, ciphertext } on the
//      user's Firestore profile.
//   5. The plaintext code is shown to the user once — they're expected
//      to write it down. We never store it.
//
// On a new device, the user pastes the code, we fetch the bundle, derive
// the same AES key, decrypt the PKCS#8 bytes, and stash them back into
// localStorage so the rest of the crypto layer keeps working.

import { base64ToBuf, bufToBase64 } from "./crypto";

const ITERATIONS = 250_000;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; // RFC 4648, no padding chars

// ---------- base32 helpers ----------

function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(value >> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const cleaned = str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of cleaned) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) throw new Error("Invalid character in recovery code.");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

// ---------- public API ----------

/** Generates a recovery code formatted as XXXX-XXXX-XXXX-XXXX-XXXX-XXXX. */
export function generateRecoveryCode() {
  // 15 bytes = 24 base32 chars (no padding).
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  const raw = base32Encode(bytes);
  return raw.match(/.{1,4}/g).join("-");
}

/** Normalizes user-typed codes (strips dashes/spaces/case). */
export function normalizeRecoveryCode(code) {
  return (code || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
}

async function deriveAesKey(code, salt) {
  const normalized = new TextEncoder().encode(normalizeRecoveryCode(code));
  if (normalized.length === 0) throw new Error("Empty recovery code.");

  const baseKey = await crypto.subtle.importKey(
    "raw",
    normalized,
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * Build the recovery bundle to store on the user's profile.
 * `privateKey` is a CryptoKey produced from importPrivateKey.
 */
export async function buildRecoveryBundle(privateKey, code) {
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await deriveAesKey(code, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aes,
    pkcs8,
  );
  return {
    algo: "PBKDF2-SHA256/AES-GCM",
    iterations: ITERATIONS,
    salt: bufToBase64(salt.buffer),
    iv: bufToBase64(iv.buffer),
    ciphertext: bufToBase64(ciphertext),
  };
}

/**
 * Decrypts a bundle with the given code. Returns the PKCS#8 private key
 * as a base64 string (so the caller can stash it in localStorage and let
 * the crypto layer importPrivateKey() it on next use).
 *
 * Throws if the code is wrong (AES-GCM auth tag failure).
 */
export async function unwrapPrivateKeyFromBundle(bundle, code) {
  const salt = new Uint8Array(base64ToBuf(bundle.salt));
  const iv = new Uint8Array(base64ToBuf(bundle.iv));
  const ciphertext = base64ToBuf(bundle.ciphertext);
  const aes = await deriveAesKey(code, salt);
  let pkcs8;
  try {
    pkcs8 = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aes,
      ciphertext,
    );
  } catch {
    throw new Error("That recovery code didn't work.");
  }
  return bufToBase64(pkcs8);
}
