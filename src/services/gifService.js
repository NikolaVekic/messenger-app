// Giphy GIF API.
//
// Tenor is being decommissioned (June 2026), so we use Giphy instead.
// Free developer keys at https://developers.giphy.com/dashboard/.
// Production-grade keys are available on request.
//
// Set VITE_GIPHY_API_KEY in your .env. Without it the GIF picker shows
// a "not configured" message rather than crashing.
//
// Giphy's free dev tier is rate-limited (100 req/h per IP) which is
// fine for a personal app; for higher volume you'd request a production
// key on the same dashboard.
//
// Attribution: per Giphy's API terms, the picker shows a "Powered by
// GIPHY" mark.

const API_BASE = "https://api.giphy.com/v1/gifs";

function apiKey() {
  return import.meta.env.VITE_GIPHY_API_KEY;
}

export function gifsEnabled() {
  return Boolean(apiKey());
}

/**
 * Search GIFs (or fetch trending when `term` is empty).
 * Returns a normalized item shape so the picker doesn't care which
 * provider it's talking to.
 */
export async function searchGifs(term, { limit = 20 } = {}) {
  if (!gifsEnabled()) throw new Error("GIF search isn't configured.");
  const q = term?.trim();
  const endpoint = q ? "search" : "trending";
  const url = new URL(`${API_BASE}/${endpoint}`);
  url.searchParams.set("api_key", apiKey());
  if (q) url.searchParams.set("q", q);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("rating", "pg-13"); // family-friendly default
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error("GIF search failed.");
  const data = await res.json();
  return (data.data ?? []).map(toGifItem);
}

function toGifItem(g) {
  const images = g.images ?? {};
  // fixed_height_small ≈ 100px tall, perfect for the grid.
  const small = images.fixed_height_small ?? images.preview_gif ?? {};
  // fixed_height ≈ 200px, a reasonable in-chat size that won't blow up bandwidth.
  const inline = images.fixed_height ?? images.original ?? small;
  return {
    id: g.id,
    title: g.title || "",
    previewUrl: small.url,
    previewW: Number(small.width) || 220,
    previewH: Number(small.height) || 180,
    fullUrl: inline.url,
  };
}
