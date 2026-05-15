import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const QUICK = ["❤️", "👍", "😂", "😮", "😢", "🔥"];

const PICKER_WIDTH = 230;
const PICKER_HEIGHT = 42;
const GAP = 6;
const MARGIN = 8;

/**
 * Anchored emoji picker. We render through a portal so the picker is
 * never clipped by the chat container's overflow, and we compute its
 * fixed position from the trigger's bounding rect — flipping below the
 * trigger when there isn't room above, and clamping horizontally so it
 * never spills past the viewport.
 */
export default function EmojiReactionPicker({
  anchorRect,
  alignRight,
  onPick,
  onClose,
}) {
  const pickerRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!anchorRect) return;
    let top = anchorRect.top - PICKER_HEIGHT - GAP;
    if (top < MARGIN) top = anchorRect.bottom + GAP;

    let left = alignRight
      ? anchorRect.right - PICKER_WIDTH
      : anchorRect.left;
    left = Math.max(
      MARGIN,
      Math.min(left, window.innerWidth - PICKER_WIDTH - MARGIN),
    );

    setPos({ top, left });
  }, [anchorRect, alignRight]);

  // Click outside / Escape / scroll closes the picker.
  useEffect(() => {
    if (!anchorRect) return;
    const onDocDown = (e) => {
      if (!pickerRef.current?.contains(e.target)) onClose?.();
    };
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    const onScroll = () => onClose?.();
    // Defer attaching mousedown to avoid catching the trigger's own click.
    const t = setTimeout(() => {
      document.addEventListener("mousedown", onDocDown);
    }, 0);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [anchorRect, onClose]);

  if (!anchorRect || !pos) return null;

  return createPortal(
    <div
      ref={pickerRef}
      role="menu"
      className="fixed z-[80] flex gap-1 rounded-full border border-line bg-surface px-2 py-1.5 shadow-card animate-fade-in"
      style={{ top: pos.top, left: pos.left }}
    >
      {QUICK.map((e) => (
        <button
          key={e}
          onClick={() => {
            onPick(e);
            onClose?.();
          }}
          className="flex h-7 w-7 items-center justify-center rounded-full text-base transition hover:scale-110 hover:bg-surface-muted"
        >
          {e}
        </button>
      ))}
    </div>,
    document.body,
  );
}
