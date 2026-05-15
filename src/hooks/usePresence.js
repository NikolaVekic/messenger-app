import { useEffect, useState } from "react";
import {
  listenPresence,
  ONLINE_THRESHOLD_MS,
  pingPresence,
} from "../services/presenceService";
import { toDate } from "../utils/format";

/** Heartbeat for the currently signed-in user. */
export function usePresenceHeartbeat(uid) {
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;

    const beat = () => {
      if (!cancelled && document.visibilityState === "visible") {
        pingPresence(uid);
      }
    };

    beat();
    const interval = setInterval(beat, 45_000);
    const onVis = () => beat();
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [uid]);
}

/** Observe one other user's lastActive timestamp and derive online state. */
export function usePresence(uid) {
  const [lastActive, setLastActive] = useState(null);

  useEffect(() => {
    if (!uid) {
      setLastActive(null);
      return;
    }
    const unsub = listenPresence(uid, setLastActive);
    return unsub;
  }, [uid]);

  // Re-tick every 30s so the relative label refreshes without a server write.
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const date = toDate(lastActive);
  if (!date) return { online: false, lastActive: null, label: "Offline" };
  const ms = Date.now() - date.getTime();
  if (ms < ONLINE_THRESHOLD_MS)
    return { online: true, lastActive: date, label: "Active now" };
  return { online: false, lastActive: date, label: formatLastSeen(ms) };
}

function formatLastSeen(ms) {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `Active ${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `Active ${h}h ago`;
  const d = Math.round(h / 24);
  return `Active ${d}d ago`;
}
