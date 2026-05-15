// Best-effort browser notifications. We only fire when:
//   - the user has granted permission,
//   - the tab is not visible (otherwise they'd see the message anyway),
//   - we have actual plaintext to show.
//
// Permission is requested lazily on the first message a user receives,
// to avoid an aggressive permission prompt on app load.

let asked = false;

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function ensureNotificationPermission() {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  if (asked) return Notification.permission;
  asked = true;
  try {
    return await Notification.requestPermission();
  } catch {
    return "default";
  }
}

export function showMessageNotification({ title, body, icon, onClick }) {
  if (!notificationsSupported()) return;
  if (Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return;
  try {
    const n = new Notification(title, {
      body,
      icon: icon || "/favicon.svg",
      tag: title, // collapse repeated notifications from the same chat
    });
    if (onClick) {
      n.onclick = () => {
        window.focus();
        onClick();
        n.close();
      };
    }
  } catch {
    // ignore
  }
}
