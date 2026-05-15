import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle, Info, X } from "react-feather";

const ToastContext = createContext(null);

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) clearTimeout(timer);
    timersRef.current.delete(id);
  }, []);

  const push = useCallback(
    (toast) => {
      const id = nextId++;
      const next = {
        id,
        kind: "info",
        duration: 4500,
        ...toast,
      };
      setToasts((list) => [...list, next]);
      if (next.duration > 0) {
        const timer = setTimeout(() => dismiss(id), next.duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      toast: (message, opts = {}) => push({ message, ...opts }),
      success: (message, opts = {}) =>
        push({ message, kind: "success", ...opts }),
      error: (message, opts = {}) =>
        push({ message, kind: "error", duration: 6500, ...opts }),
      info: (message, opts = {}) => push({ message, kind: "info", ...opts }),
      dismiss,
    }),
    [push, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

function ToastViewport({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4 sm:bottom-6">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDismiss }) {
  const palette = {
    info: { ring: "ring-line", icon: <Info size={16} className="text-brand" /> },
    success: {
      ring: "ring-emerald-300/60",
      icon: <CheckCircle size={16} className="text-emerald-600" />,
    },
    error: {
      ring: "ring-red-300/60",
      icon: <AlertTriangle size={16} className="text-red-600" />,
    },
  }[toast.kind];

  return (
    <div
      className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-xl bg-surface px-3 py-2 text-sm shadow-card ring-1 animate-toast-in ${palette.ring}`}
      role="status"
    >
      <span className="mt-0.5 shrink-0">{palette.icon}</span>
      <span className="flex-1 text-ink">{toast.message}</span>
      <button
        onClick={onDismiss}
        className="rounded p-0.5 text-ink-muted hover:bg-surface-muted"
        aria-label="Dismiss"
      >
        <X size={14} />
      </button>
    </div>
  );
}
