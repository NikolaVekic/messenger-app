import { useEffect, useRef } from "react";

/**
 * Wire mobile system-back (browser back / Android back gesture / swipe)
 * to an in-app handler. When `active` becomes true:
 *   1. We push a history state, so the next back navigates within the app.
 *   2. We listen for popstate; when fired, we call `onBack()`.
 *   3. If `active` becomes false from inside the app (user tapped a close
 *      button), we pop the state we pushed so history stays clean.
 *
 * Only runs on small viewports — desktop browser-back retains its usual
 * meaning (previous page).
 */
function isMobile() {
  return typeof window !== "undefined" && window.innerWidth < 768;
}

export function useMobileBack(active, onBack) {
  // Keep the latest handler in a ref so we don't tear down on every render.
  const handlerRef = useRef(onBack);
  handlerRef.current = onBack;

  const pushedRef = useRef(false);

  useEffect(() => {
    if (!active || !isMobile()) return;

    // Push a marker so the next system-back is consumed by us.
    history.pushState({ mkoBack: Date.now() }, "");
    pushedRef.current = true;

    const onPop = () => {
      pushedRef.current = false; // history popped it for us
      handlerRef.current?.();
    };
    window.addEventListener("popstate", onPop);

    return () => {
      window.removeEventListener("popstate", onPop);
      // Closed programmatically (not via back button) — pop our state so
      // history doesn't accumulate phantom entries.
      if (pushedRef.current) {
        pushedRef.current = false;
        try {
          history.back();
        } catch {
          /* nothing to do */
        }
      }
    };
  }, [active]);
}
