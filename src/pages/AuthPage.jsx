import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { auth } from "../lib/firebase";
import { ensureUserDoc } from "../services/userService";

const DEFAULT_PHOTO = "/profile/2.png";

export default function AuthPage() {
  const navigate = useNavigate();
  const [active, setActive] = useState(false); // active = "register" panel showing
  const [signInErr, setSignInErr] = useState("");
  const [signUpErr, setSignUpErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // After a successful login we play a brief opacity fade on the auth
  // card before navigating. AppLayout fades in to match. Kept short so
  // it doesn't read as motion.
  const finishAndGoHome = () => {
    setLeaving(true);
    window.setTimeout(() => navigate("/", { replace: true }), 200);
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (busy) return;
    setSignInErr("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await ensureUserDoc(cred.user);
      finishAndGoHome();
    } catch (err) {
      setSignInErr(humanizeAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    if (busy) return;
    setSignUpErr("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const displayName = String(form.get("displayName") || "").trim();
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    if (!displayName) {
      setSignUpErr("Please enter a display name.");
      setBusy(false);
      return;
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, {
        displayName,
        photoURL: DEFAULT_PHOTO,
      });
      await ensureUserDoc({
        ...cred.user,
        displayName,
        photoURL: DEFAULT_PHOTO,
      });
      finishAndGoHome();
    } catch (err) {
      setSignUpErr(humanizeAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // The auth page is its own visual moment — keep it light-themed even
  // when the user has the app set to dark. We do that by re-defining the
  // semantic color tokens locally so every Tailwind class that reads
  // them (text-ink, bg-surface-muted, border-line, …) resolves to a
  // light palette here, without touching every individual class name.
  const lightTokens = {
    "--c-surface": "255 255 255",
    "--c-surface-muted": "241 245 249", // slate-100
    "--c-surface-subtle": "248 250 252", // slate-50
    "--c-ink": "15 23 42", // slate-900
    "--c-ink-muted": "100 116 139", // slate-500
    "--c-ink-faint": "148 163 184", // slate-400
    "--c-line": "226 232 240", // slate-200
    "--c-brand": "10 132 255",
    "--c-brand-hover": "0 112 224",
  };

  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-100 to-indigo-100 px-4 py-8 text-ink"
      style={lightTokens}
    >
      <div
        className={`auth-container rounded-2xl bg-white shadow-card ${
          active ? "active" : ""
        } ${leaving ? "animate-auth-leave" : ""}`}
      >
        {/* Sign in */}
        <div className="auth-form auth-sign-in">
          <form
            onSubmit={handleSignIn}
            className="flex h-full flex-col items-center justify-center bg-white px-8 py-8 sm:px-10"
          >
            <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>

            <p className="mt-3 text-xs text-ink-muted">
              Use your email and password
            </p>

            <AuthInput
              name="email"
              type="email"
              placeholder="Email"
              autoComplete="email"
            />
            <AuthInput
              name="password"
              type="password"
              placeholder="Password"
              autoComplete="current-password"
            />

            <a href="#" className="self-end text-xs text-ink-muted hover:text-ink">
              Forgot your password?
            </a>

            {signInErr && (
              <p className="mt-2 w-full rounded-lg bg-red-50 px-3 py-2 text-center text-xs text-red-700">
                {signInErr}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-4 cursor-pointer rounded-lg border border-transparent bg-brand px-8 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-brand-hover disabled:opacity-50 md:text-sm"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>

            <button
              type="button"
              onClick={() => setActive(true)}
              className="mt-4 text-xs text-brand sm:hidden"
            >
              New here? Create an account
            </button>
          </form>
        </div>

        {/* Sign up */}
        <div className="auth-form auth-sign-up">
          <form
            onSubmit={handleSignUp}
            className="flex h-full flex-col items-center justify-center bg-white px-8 py-8 sm:px-10"
          >
            <h1 className="text-2xl font-semibold tracking-tight">
              Create account
            </h1>

            <p className="mt-3 text-xs text-ink-muted">
              Use your email to register
            </p>

            <AuthInput
              name="displayName"
              type="text"
              placeholder="Name"
              autoComplete="name"
            />
            <AuthInput
              name="email"
              type="email"
              placeholder="Email"
              autoComplete="email"
            />
            <AuthInput
              name="password"
              type="password"
              placeholder="Password"
              autoComplete="new-password"
            />

            {signUpErr && (
              <p className="mt-2 w-full rounded-lg bg-red-50 px-3 py-2 text-center text-xs text-red-700">
                {signUpErr}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-4 cursor-pointer rounded-lg border border-transparent bg-brand px-8 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-brand-hover disabled:opacity-50 md:text-sm"
            >
              {busy ? "Creating…" : "Sign up"}
            </button>

            <button
              type="button"
              onClick={() => setActive(false)}
              className="mt-4 text-xs text-brand sm:hidden"
            >
              Already have an account? Sign in
            </button>
          </form>
        </div>

        {/* Sliding toggle overlay (desktop / tablet) */}
        <div className="auth-toggle-container">
          <div className="auth-toggle">
            <div className="auth-toggle-panel auth-toggle-left">
              <h1 className="text-2xl font-semibold tracking-tight">
                Welcome back!
              </h1>
              <p className="my-5 text-sm leading-normal">
                Enter your personal details to use all of the site's features.
              </p>
              <button
                type="button"
                onClick={() => setActive(false)}
                className="cursor-pointer rounded-lg border border-white/70 bg-transparent px-8 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-white/10 md:text-sm"
              >
                Sign in
              </button>
            </div>
            <div className="auth-toggle-panel auth-toggle-right">
              <h1 className="text-2xl font-semibold tracking-tight">
                Hello, friend!
              </h1>
              <p className="my-5 text-sm leading-normal">
                Register with your personal details to use all of the site's features.
              </p>
              <button
                type="button"
                onClick={() => setActive(true)}
                className="cursor-pointer rounded-lg border border-white/70 bg-transparent px-8 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-white/10 md:text-sm"
              >
                Sign up
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AuthInput(props) {
  return (
    <input
      {...props}
      className="my-1.5 w-full rounded-lg border border-line bg-surface-muted px-4 py-2 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20"
    />
  );
}

function humanizeAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/invalid-email":
      return "That email doesn't look right.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Wrong email or password.";
    case "auth/email-already-in-use":
      return "That email is already registered.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    default:
      return err?.message || "Something went wrong. Please try again.";
  }
}
