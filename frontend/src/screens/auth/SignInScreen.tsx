import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/ui";
import { Glyph } from "../../components/Glyph";
import { LogoMark } from "../../components/Logo";
import { continueAsGuest, googleEnabled, signIn, signInWithGoogle, signUp } from "../../data/auth";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { supabase } from "../../lib/supabase";
import "./auth.css";

export function SignInScreen() {
  const online = useOnlineStatus();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok?: boolean } | null>(null);
  const [google, setGoogle] = useState(false);
  const [guestName, setGuestName] = useState("");

  useEffect(() => {
    void googleEnabled().then(setGoogle);
  }, []);

  async function handleGoogle() {
    setBusy(true);
    setMessage(null);
    try {
      await signInWithGoogle(); // the page leaves for Google here
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err) });
      setBusy(false);
    }
  }

  async function handleGuest() {
    setBusy(true);
    setMessage(null);
    try {
      await continueAsGuest(guestName);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "signin") await signIn(email, password);
      else {
        const signedIn = await signUp(name, email, password);
        if (!signedIn) setMessage({ text: "Check your inbox. Tap the link we sent, then sign in.", ok: true });
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: "signin" | "signup") {
    setMode(next);
    setMessage(null);
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <svg className="auth-contours" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <g fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="1.5">
            <path d="M-20 60 C 60 30, 120 90, 200 60 S 340 10, 420 50" />
            <path d="M-20 92 C 70 62, 130 122, 210 92 S 350 44, 420 84" />
            <path d="M-20 214 C 80 184, 150 244, 230 210 S 360 170, 420 200" />
            <path d="M-20 246 C 90 216, 160 276, 240 244 S 370 204, 420 234" />
            <path d="M-20 278 C 100 248, 170 306, 250 276 S 380 238, 420 266" />
            <ellipse cx="320" cy="150" rx="46" ry="26" />
            <ellipse cx="320" cy="150" rx="78" ry="46" />
            <ellipse cx="320" cy="150" rx="112" ry="68" />
          </g>
        </svg>
        <div className="auth-brand">
          <LogoMark size={76} className="auth-mark" />
          <h2 className="auth-name">
            Maple<span>Hunt</span>
          </h2>
          <p className="auth-tagline">Hunt Ontario with or without signal.</p>
        </div>
      </div>

      <div className="auth-sheet">
        <form className="auth-card" onSubmit={handleSubmit}>
          <div className="auth-switcher" role="tablist" aria-label="Account">
            <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "active" : ""} onClick={() => switchMode("signin")}>
              Sign in
            </button>
            <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => switchMode("signup")}>
              Create account
            </button>
          </div>

          <div>
            <h1 className="visually-hidden">{mode === "signin" ? "Sign in" : "Create account"}</h1>
            <p className="auth-lead">{mode === "signin" ? "Welcome back" : "Let's get you set up"}</p>
          </div>

          {!supabase && (
            <p className="auth-note auth-note-warn">
              <Glyph name="info" size={18} />
              <span>
                Sign-in isn't set up on this build yet. Add <code>VITE_SUPABASE_ANON_KEY</code> to <code>frontend/.env</code>.
              </span>
            </p>
          )}

          {google && (
            <>
              <button type="button" className="auth-google" onClick={() => void handleGoogle()} disabled={busy || !online}>
                <GoogleLogo />
                Continue with Google
              </button>
              <div className="auth-or">
                <span>or</span>
              </div>
            </>
          )}

          {mode === "signup" && (
            <label className="auth-field">
              <span className="auth-label">Your name</span>
              <span className="auth-input">
                <Glyph name="user" size={19} />
                <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="What your party calls you" />
              </span>
            </label>
          )}
          <label className="auth-field">
            <span className="auth-label">Email</span>
            <span className="auth-input">
              <Glyph name="mail" size={19} />
              <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </span>
          </label>
          <label className="auth-field">
            <span className="auth-label">Password</span>
            <span className="auth-input">
              <Glyph name="lock" size={19} />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signin" ? "Password" : "6 characters or more"}
              />
              <button type="button" className="auth-eye" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? "Hide password" : "Show password"}>
                <Glyph name={showPassword ? "eyeOff" : "eye"} size={19} />
              </button>
            </span>
          </label>

          {!online && (
            <p className="auth-note auth-note-warn">
              <Glyph name="cloudOff" size={18} />
              <span>No signal right now. You can still look around as a guest.</span>
            </p>
          )}
          {message && (
            <p className={message.ok ? "auth-note auth-note-ok" : "auth-note auth-note-warn"} role="alert">
              <Glyph name={message.ok ? "checkCircle" : "alert"} size={18} />
              <span>{message.text}</span>
            </p>
          )}

          <Button type="submit" block disabled={busy || !online || !supabase}>
            {busy ? <span className="auth-spinner" aria-hidden /> : null}
            {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>

        <div className="auth-guest">
          <p className="auth-guest-title">Just looking?</p>
          <label className="auth-field">
            <span className="visually-hidden">Your name (optional)</span>
            <span className="auth-input">
              <Glyph name="user" size={18} />
              <input autoComplete="nickname" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Your name (optional)" />
            </span>
          </label>
          <Button type="button" variant="outline" block disabled={busy} onClick={() => void handleGuest()}>
            Continue as guest
          </Button>
          <p className="auth-guest-sub">Sign up later and keep what you've logged.</p>
        </div>

        <p className="auth-legal">Always check land access and the official regulations.</p>
      </div>
    </div>
  );
}

/** Google's "G" mark, as required on Google sign-in buttons. */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
