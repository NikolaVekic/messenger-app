// Client-side image processing helpers.
//
//   - fileToAvatarDataUrl(file)  → 256×256 square JPEG data URL (~20 KB).
//     Used for profile + group avatars; stored inline on the user/chat doc.
//
//   - fileToChatImageBlob(file)  → JPEG Blob ≤ 1280px long-edge, q=0.82.
//     Used for in-chat attachments; uploaded to Firebase Storage.
//
//   - readAsArrayBuffer(file)    → low-level helper.
//
// Why two flavors? Avatars are tiny and rarely change so we skip Storage
// entirely (one less moving part). Chat attachments are larger and many
// per chat, so they belong in Storage with strict rules.

const MAX_AVATAR_INPUT = 5 * 1024 * 1024; // 5 MB raw input
const AVATAR_OUTPUT_SIZE = 256;
const AVATAR_QUALITY = 0.85;
const MAX_AVATAR_OUTPUT = 200 * 1024; // 200 KB encoded

const MAX_CHAT_IMAGE_INPUT = 15 * 1024 * 1024; // 15 MB raw input
const CHAT_IMAGE_MAX_EDGE = 1280;
const CHAT_IMAGE_QUALITY = 0.82;
const MAX_CHAT_IMAGE_OUTPUT = 1.5 * 1024 * 1024; // 1.5 MB encoded ceiling

export const LIMITS = {
  AVATAR_MAX_INPUT_MB: MAX_AVATAR_INPUT / 1024 / 1024,
  CHAT_IMAGE_MAX_INPUT_MB: MAX_CHAT_IMAGE_INPUT / 1024 / 1024,
};

// ---------- avatars (data URL) ----------

export async function fileToAvatarDataUrl(file) {
  validateImage(file, MAX_AVATAR_INPUT);
  const img = await loadImageFromFile(file);
  const dataUrl = squareDownscale(img, AVATAR_OUTPUT_SIZE, AVATAR_QUALITY);
  if (dataUrl.length > MAX_AVATAR_OUTPUT) {
    throw new Error("Compressed image is still too large. Pick a smaller one.");
  }
  return dataUrl;
}

// ---------- chat attachments (Blob) ----------

export async function fileToChatImageBlob(file) {
  validateImage(file, MAX_CHAT_IMAGE_INPUT);
  const img = await loadImageFromFile(file);
  const blob = await fitDownscale(
    img,
    CHAT_IMAGE_MAX_EDGE,
    CHAT_IMAGE_QUALITY,
  );
  if (blob.size > MAX_CHAT_IMAGE_OUTPUT) {
    throw new Error(
      `Image is too large after compression (${(blob.size / 1024 / 1024).toFixed(1)} MB).`,
    );
  }
  return blob;
}

// ---------- internals ----------

function validateImage(file, maxBytes) {
  if (!file) throw new Error("No file selected.");
  if (!file.type.startsWith("image/")) {
    throw new Error("That file isn't an image.");
  }
  if (file.size > maxBytes) {
    throw new Error(`Image is too large. Max ${maxBytes / 1024 / 1024} MB.`);
  }
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't decode that image."));
    };
    img.src = url;
  });
}

function squareDownscale(img, size, quality) {
  const sourceSize = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - sourceSize) / 2;
  const sy = (img.naturalHeight - sourceSize) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sourceSize, sourceSize, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", quality);
}

function fitDownscale(img, maxEdge, quality) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const outW = Math.round(w * scale);
  const outH = Math.round(h * scale);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, outW, outH);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Encoding failed."))),
      "image/jpeg",
      quality,
    );
  });
}
