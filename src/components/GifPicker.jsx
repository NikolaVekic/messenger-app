import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search as SearchIcon, X } from "react-feather";
import { gifsEnabled, searchGifs } from "../services/gifService";

/**
 * Floating GIF picker. Renders through a portal so it can't be clipped
 * by the input bar's overflow. Anchored to the trigger element via
 * its bounding rect.
 */
export default function GifPicker({ anchorRect, onPick, onClose }) {
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [pos, setPos] = useState(null);

  // Position above the trigger, clamped to viewport.
  useEffect(() => {
    if (!anchorRect) return;
    const PANEL_W = 360;
    const PANEL_H = 420;
    const GAP = 8;
    const MARGIN = 8;
    let top = anchorRect.top - PANEL_H - GAP;
    if (top < MARGIN) top = anchorRect.bottom + GAP;
    let left = anchorRect.left - 40; // slightly to the left of the icon
    left = Math.max(
      MARGIN,
      Math.min(left, window.innerWidth - PANEL_W - MARGIN),
    );
    setPos({ top, left, width: PANEL_W, height: PANEL_H });
  }, [anchorRect]);

  // Click outside / Esc closes.
  useEffect(() => {
    if (!anchorRect) return;
    const onDown = (e) => {
      if (!panelRef.current?.contains(e.target)) onClose?.();
    };
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    const t = setTimeout(
      () => document.addEventListener("mousedown", onDown),
      0,
    );
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [anchorRect, onClose]);

  // Auto-focus search input + load featured GIFs on open.
  useEffect(() => {
    if (!anchorRect) return;
    setTimeout(() => inputRef.current?.focus(), 0);
    if (gifsEnabled()) doSearch("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorRect]);

  // Debounced search.
  useEffect(() => {
    if (!anchorRect || !gifsEnabled()) return;
    const t = setTimeout(() => doSearch(term), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const doSearch = async (q) => {
    setErr("");
    setLoading(true);
    try {
      setResults(await searchGifs(q));
    } catch (e) {
      setErr(e.message || "Search failed.");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  if (!anchorRect || !pos) return null;

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      className="fixed z-[80] flex flex-col overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-line animate-fade-in"
      style={{
        top: pos.top,
        left: pos.left,
        width: pos.width,
        height: pos.height,
      }}
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <SearchIcon size={14} className="text-ink-faint" />
        <input
          ref={inputRef}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search GIFs"
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint"
        />
        <button
          onClick={onClose}
          className="rounded p-0.5 text-ink-muted hover:bg-surface-muted"
          aria-label="Close"
        >
          <X size={14} />
        </button>
      </div>

      {!gifsEnabled() ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-sm font-medium">GIF search isn't configured.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Add <code>VITE_GIPHY_API_KEY</code> to your <code>.env</code> and
            restart the dev server. Free keys at{" "}
            <a
              href="https://developers.giphy.com/dashboard/"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              developers.giphy.com
            </a>
            .
          </p>
        </div>
      ) : err ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-ink-muted">
          {err}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto thin-scroll p-2">
          {loading && results.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-muted">
              Loading…
            </p>
          ) : results.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-muted">
              No GIFs found.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {results.map((g) => (
                <button
                  key={g.id}
                  onClick={() => {
                    onPick(g);
                    onClose?.();
                  }}
                  className="overflow-hidden rounded-lg ring-1 ring-line transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-brand"
                  title={g.title}
                >
                  <img
                    src={g.previewUrl}
                    alt={g.title}
                    className="h-32 w-full object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="border-t border-line bg-surface-subtle px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
        Powered by GIPHY
      </div>
    </div>,
    document.body,
  );
}
