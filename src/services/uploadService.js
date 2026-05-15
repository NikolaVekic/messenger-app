// Image upload via Cloudinary's unsigned-upload endpoint.
//
// Why Cloudinary instead of Firebase Storage?
//   Firebase Storage requires the Blaze (pay-as-you-go) plan since
//   late 2024, which means attaching a card. Cloudinary's free tier
//   (25 GB storage, 25 GB bandwidth/month) needs no card and is more
//   than enough for a chat app's images at our scale.
//
// Security model:
//   * Unsigned uploads use a server-side preset (we configured ours
//     to enforce 2 MB max, restrict to image/* formats, and dump
//     everything in the `chatImages` folder).
//   * The cloud name + preset name are intentionally public — they're
//     embedded in client code on every Cloudinary integration. The
//     API Secret stays server-only and is NOT used here.
//   * The picker is gated by our app's chat-membership rules (you
//     can only attach an image to a chat you're in — the chat doc
//     update would otherwise fail at the Firestore rule level).

import { fileToChatImageBlob } from "../utils/image";

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

export function uploadsConfigured() {
  return Boolean(CLOUD_NAME && UPLOAD_PRESET);
}

/**
 * Resize → compress → POST to Cloudinary → return the public URL.
 * Throws on misconfig or network/upload error so the caller can toast.
 */
export async function uploadChatImage({ chatId, senderUid, file }) {
  if (!uploadsConfigured()) {
    throw new Error(
      "Image hosting isn't configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env.",
    );
  }
  if (!chatId || !senderUid) throw new Error("Missing chat/sender id.");

  const blob = await fileToChatImageBlob(file);

  const form = new FormData();
  form.append("file", blob);
  form.append("upload_preset", UPLOAD_PRESET);
  // Tags make uploads searchable in the Media Library and let us
  // later identify orphans for cleanup.
  form.append("tags", `chat:${chatId},sender:${senderUid}`);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    { method: "POST", body: form },
  );
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = await res.json();
      detail = j?.error?.message ?? detail;
    } catch {
      /* ignore */
    }
    throw new Error(`Upload failed: ${detail}`);
  }
  const data = await res.json();
  return data.secure_url;
}
