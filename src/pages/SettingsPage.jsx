import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  Copy,
  Key,
  Moon,
  Sun,
  Trash2,
  Upload,
} from "react-feather";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import { auth } from "../lib/firebase";
import { useAuth } from "../context/AuthContext";
import { useChatContext } from "../context/ChatContext";
import { useTheme } from "../context/ThemeContext";
import {
  clearRecoveryBundle,
  hasRecoveryBundle,
  restoreWithRecoveryCode,
  setupRecoveryCode,
  updateUserPhoto,
} from "../services/userService";
import { clearChatKeyCache } from "../lib/chatKeys";
import { clearMessageDecryptionCache } from "../hooks/useChatMessages";
import { generateRecoveryCode } from "../lib/recovery";
import Avatar from "../components/Avatar";
import { PRESET_AVATARS } from "../utils/avatars";
import { fileToAvatarDataUrl } from "../utils/image";

export default function SettingsPage() {
  const { currentUser } = useAuth();
  const { openView, closeChat } = useChatContext();

  const goBack = () => {
    closeChat();
    openView("chats");
  };

  return (
    <section className="flex h-full flex-col bg-surface">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-5 py-4">
        <button
          onClick={goBack}
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted md:hidden"
          aria-label="Back"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold">Settings</h1>
          <p className="truncate text-xs text-ink-muted">
            Update your profile photo and password.
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto thin-scroll p-5">
        <div className="mx-auto max-w-2xl space-y-8">
          <ProfilePhotoSection user={currentUser} />
          <AppearanceSection />
          <PasswordSection user={currentUser} />
          <RecoveryCodeSection user={currentUser} />
          <SecuritySection />
        </div>
      </div>
    </section>
  );
}

function Section({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && (
        <p className="mt-1 text-xs text-ink-muted">{description}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ProfilePhotoSection({ user }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef(null);

  const pick = async (url) => {
    if (busy || !user) return;
    setBusy(true);
    setMsg("");
    try {
      await updateProfile(auth.currentUser, { photoURL: url });
      await updateUserPhoto({ ...user, displayName: user.displayName }, url);
      setMsg("Profile photo updated.");
    } catch (err) {
      setMsg(err.message || "Could not update photo.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      await pick(dataUrl);
    } catch (err) {
      setMsg(err.message || "Could not use that image.");
    }
  };

  return (
    <Section
      title="Profile photo"
      description="Pick a preset or upload your own. Your photo updates everywhere you appear."
    >
      <div className="mb-5 flex items-center gap-3">
        <Avatar src={user?.photoURL} name={user?.displayName} size={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{user?.displayName}</p>
          <p className="truncate text-xs text-ink-muted">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
        >
          <Upload size={14} />
          Upload
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleUpload}
        />
      </div>

      <div className="grid grid-cols-5 gap-3 sm:grid-cols-10">
        {PRESET_AVATARS.map((url) => {
          const active = user?.photoURL === url;
          return (
            <button
              key={url}
              onClick={() => pick(url)}
              disabled={busy}
              className={`relative aspect-square overflow-hidden rounded-full ring-2 transition ${
                active ? "ring-brand" : "ring-transparent hover:ring-line"
              } ${busy ? "opacity-50" : ""}`}
              title={active ? "Current" : "Set as avatar"}
            >
              <img
                src={url}
                alt=""
                className="h-full w-full object-cover"
              />
              {active && (
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white">
                  <Check size={12} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {msg && <p className="mt-3 text-xs text-ink-muted">{msg}</p>}
    </Section>
  );
}

function PasswordSection({ user }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ ok: false, text: "" });

  const submit = async (e) => {
    e.preventDefault();
    setMsg({ ok: false, text: "" });
    if (next.length < 6) {
      return setMsg({ ok: false, text: "New password must be at least 6 characters." });
    }
    setBusy(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, current);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, next);
      setCurrent("");
      setNext("");
      setMsg({ ok: true, text: "Password updated." });
    } catch (err) {
      const code = err?.code || "";
      setMsg({
        ok: false,
        text:
          code === "auth/invalid-credential" || code === "auth/wrong-password"
            ? "Current password is wrong."
            : err.message || "Could not update password.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Password" description="Use a strong password you don't use anywhere else.">
      <form onSubmit={submit} className="space-y-3">
        <Field
          label="Current password"
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          required
        />
        <Field
          label="New password"
          type="password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
          required
        />
        {msg.text && (
          <p
            className={`text-xs ${
              msg.ok ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {msg.text}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !current || !next}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>
    </Section>
  );
}

function SecuritySection() {
  return (
    <Section
      title="Encryption"
      description="Messages in new chats are end-to-end encrypted with a per-chat AES-256 key. Your private key lives in this browser only."
    >
      <ul className="list-disc space-y-1 pl-5 text-xs text-ink-muted">
        <li>Your private key never leaves this browser.</li>
        <li>Removing site data (cookies + localStorage) will erase your key.</li>
        <li>
          Set up a recovery code (above) so you can restore your key on
          another device.
        </li>
      </ul>
    </Section>
  );
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const opts = [
    { v: "light", icon: <Sun size={14} />, label: "Light" },
    { v: "dark", icon: <Moon size={14} />, label: "Dark" },
  ];
  return (
    <Section
      title="Appearance"
      description="Switch between light and dark theme. We follow your system preference by default."
    >
      <div className="inline-flex rounded-lg border border-line bg-surface-muted p-1">
        {opts.map((o) => {
          const active = theme === o.v;
          return (
            <button
              key={o.v}
              onClick={() => setTheme(o.v)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-surface text-ink shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {o.icon}
              {o.label}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function RecoveryCodeSection({ user }) {
  const [hasBundle, setHasBundle] = useState(null); // null = loading
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showCode, setShowCode] = useState(null); // plaintext code, shown once
  const [copied, setCopied] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  const refresh = async () => {
    if (!user?.uid) return;
    const exists = await hasRecoveryBundle(user.uid);
    setHasBundle(exists);
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const generate = async () => {
    if (busy) return;
    setBusy(true);
    setErr("");
    setAcknowledged(false);
    setCopied(false);
    try {
      const code = generateRecoveryCode();
      await setupRecoveryCode(user, code);
      setShowCode(code);
      setHasBundle(true);
    } catch (e) {
      setErr(e.message || "Could not generate a code.");
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (busy) return;
    if (
      !confirm(
        "Remove your recovery code? You won't be able to restore your key on another device until you generate a new one.",
      )
    )
      return;
    setBusy(true);
    setErr("");
    try {
      await clearRecoveryBundle(user);
      setHasBundle(false);
    } catch (e) {
      setErr(e.message || "Could not remove the code.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!showCode) return;
    try {
      await navigator.clipboard.writeText(showCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard might not be available; user can still hand-copy */
    }
  };

  return (
    <Section
      title="Recovery code"
      description="Write down a code so you can restore your encryption key on another device or after clearing site data."
    >
      {showCode ? (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <p>
              <strong>Write this down somewhere safe.</strong> We don't store
              the plaintext — if you lose it we can't recover it for you.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-muted px-3 py-3">
            <code className="select-all font-mono text-sm tracking-widest">
              {showCode}
            </code>
            <button
              type="button"
              onClick={copy}
              className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-xs font-medium hover:bg-surface-muted"
              title="Copy"
            >
              <Copy size={12} />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <label className="flex items-start gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5"
            />
            I've written this code down somewhere safe.
          </label>

          <button
            type="button"
            disabled={!acknowledged}
            onClick={() => setShowCode(null)}
            className="w-full rounded-lg bg-brand py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
          >
            Done
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {hasBundle === null && (
            <p className="text-sm text-ink-faint">Loading…</p>
          )}

          {hasBundle === false && (
            <>
              <p className="rounded-lg bg-surface-muted px-3 py-2 text-xs text-ink-muted">
                No recovery code yet. Without one, signing in on a new browser
                means losing access to your message history.
              </p>
              <button
                type="button"
                onClick={generate}
                disabled={busy}
                className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <Key size={14} />
                {busy ? "Generating…" : "Generate recovery code"}
              </button>
            </>
          )}

          {hasBundle === true && (
            <>
              <p className="flex items-center gap-2 text-sm text-emerald-700">
                <Check size={14} /> Recovery code is set up.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={generate}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-50"
                >
                  <Key size={12} />
                  {busy ? "Generating…" : "Generate new code"}
                </button>
                <button
                  type="button"
                  onClick={clear}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 size={12} />
                  Remove
                </button>
              </div>
              <p className="text-xs text-ink-muted">
                Generating a new code invalidates the previous one.
              </p>
            </>
          )}

          {err && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {err}
            </p>
          )}

          <RestoreFromCode user={user} />
        </div>
      )}
    </Section>
  );
}

function RestoreFromCode({ user }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ ok: false, text: "" });

  const submit = async (e) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setMsg({ ok: false, text: "" });
    try {
      await restoreWithRecoveryCode(user, code);
      // Hard reload — clears every in-memory cache (chat keys, message
      // decryption, sidebar previews) that was built with the old key.
      window.location.reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message || "Couldn't restore." });
      setBusy(false);
    }
  };

  return (
    <details className="mt-2 rounded-lg border border-line bg-surface-subtle">
      <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink">
        Have a recovery code from another device?
      </summary>
      <form onSubmit={submit} className="border-t border-line p-3 space-y-2">
        <p className="text-xs text-ink-muted">
          Pasting a code here overwrites the private key in this browser
          with the one stored in your recovery bundle. Use this if your
          messages are showing as <code>[encrypted]</code> or if you've
          just signed in on a new device.
        </p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm tracking-widest outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        {msg.text && (
          <p
            className={`text-xs ${
              msg.ok ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {msg.text}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !code.trim()}
          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          {busy ? "Restoring…" : "Restore from code"}
        </button>
      </form>
    </details>
  );
}

function Field({ label, ...inputProps }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      <input
        {...inputProps}
        className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
      />
    </label>
  );
}
