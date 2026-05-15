import { useState } from "react";
import { signOut } from "firebase/auth";
import { AlertTriangle, Key, RefreshCw } from "react-feather";
import { auth } from "../lib/firebase";
import {
  restoreWithRecoveryCode,
  startFreshKeyPair,
} from "../services/userService";
import Logo from "./Logo";

/**
 * Full-screen overlay shown when the signed-in user has no usable
 * private key in this browser:
 *
 *   - "needs-recovery": their account has a bundle on file. Ask for the
 *     code and restore.
 *
 *   - "needs-decision": no bundle on file. Either they need to sign in
 *     on a browser where they still have the key (and set up a recovery
 *     code there), or accept that past messages stay unreadable here
 *     and start with a fresh key.
 */
export default function KeyRecoveryBlocker({ status, user, onResolved }) {
  if (status === "needs-recovery") {
    return <RecoverPanel user={user} onDone={onResolved} />;
  }
  if (status === "needs-decision") {
    return <DecisionPanel user={user} onDone={onResolved} />;
  }
  return null;
}

function Shell({ children }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-card">
        <div className="mb-4 flex items-center gap-3">
          <Logo size={32} />
          <div>
            <h1 className="text-sm font-semibold">Restore encryption</h1>
            <p className="text-xs text-ink-muted">
              We didn't find your private key in this browser.
            </p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function RecoverPanel({ user, onDone }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showFresh, setShowFresh] = useState(false);

  const submit = async (e) => {
    e?.preventDefault?.();
    if (!code.trim()) return;
    setBusy(true);
    setErr("");
    try {
      await restoreWithRecoveryCode(user, code);
      // Hard reload — clears every in-memory cache (chat keys, message
      // decryption, sidebar previews) that was built with the old/null
      // private key, so chats decrypt fresh on the next render.
      window.location.reload();
    } catch (e) {
      setErr(e.message || "Couldn't restore from that code.");
      setBusy(false);
    }
  };

  if (showFresh) {
    return (
      <Shell>
        <ConfirmFresh user={user} onDone={onDone} onCancel={() => setShowFresh(false)} />
      </Shell>
    );
  }

  return (
    <Shell>
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Key size={12} /> Enter your recovery code
          </span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm tracking-widest outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
        </label>

        {err && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {err}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !code.trim()}
          className="w-full rounded-lg bg-brand py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          {busy ? "Restoring…" : "Restore"}
        </button>
      </form>

      <div className="mt-5 border-t border-line pt-3 text-xs text-ink-muted">
        <p>Lost your recovery code?</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setShowFresh(true)}
            className="font-medium text-red-600 hover:underline"
          >
            Start fresh (lose past messages)
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="font-medium text-ink hover:underline"
          >
            Sign out
          </button>
        </div>
      </div>
    </Shell>
  );
}

function DecisionPanel({ user, onDone }) {
  const [showFresh, setShowFresh] = useState(false);

  if (showFresh) {
    return (
      <Shell>
        <ConfirmFresh user={user} onDone={onDone} onCancel={() => setShowFresh(false)} />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <p>
            This account has an encryption key from another browser, but no
            recovery code is set up. To read your old messages here, sign in
            on the original browser and create a recovery code from Settings,
            then come back.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFresh(true)}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface py-2 text-sm font-medium text-red-600 hover:bg-red-50"
        >
          <RefreshCw size={14} />
          Start fresh on this browser
        </button>

        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full rounded-lg py-2 text-xs font-medium text-ink-muted hover:bg-surface-muted"
        >
          Sign out
        </button>
      </div>
    </Shell>
  );
}

function ConfirmFresh({ user, onDone, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await startFreshKeyPair(user);
      window.location.reload();
    } catch (e) {
      setErr(e.message || "Couldn't generate fresh keys.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">This can't be undone.</p>
          <p>
            We'll generate a new keypair on this browser. Messages encrypted to
            your old key (in existing chats) won't be readable for you anymore.
            Friends won't lose anything on their side.
          </p>
        </div>
      </div>

      {err && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {err}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="flex-1 rounded-lg border border-line bg-surface py-2 text-sm font-medium hover:bg-surface-muted disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={go}
          disabled={busy}
          className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          {busy ? "Resetting…" : "Yes, start fresh"}
        </button>
      </div>
    </div>
  );
}
