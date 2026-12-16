"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase/browser.js";

const views = {
  signin: {
    title: "Welcome back",
    description: "Sign in to your producer workspace.",
    action: "Sign in",
  },
  register: {
    title: "Create your workspace",
    description: "Keep your mixes, feedback, and visualizers together.",
    action: "Create account",
  },
  resend: {
    title: "Request a new confirmation",
    description: "Enter the email address you used for your producer account.",
    action: "Send confirmation link",
  },
  recover: {
    title: "Reset your password",
    description: "We’ll email you a link to choose a new password.",
    action: "Send reset link",
  },
};

export default function Credentials({
  next,
  linkError,
  initialMode = "signin",
  publicEmailEnabled = false,
}) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    const mask = () => {
      if (document.hidden) setVisible(false);
    };
    document.addEventListener("visibilitychange", mask);
    return () => document.removeEventListener("visibilitychange", mask);
  }, []);

  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    linkError
      ? initialMode === "recover"
        ? "That reset link is invalid or has expired. Request a fresh link below."
        : "We couldn’t verify that link. Sign in or request a fresh link."
      : "",
  );
  const view = views[mode];
  const usePassword = mode === "register" || mode === "signin";
  function switchMode(target) {
    setVisible(false);
    setMode(target);
    setError("");
    setMessage("");
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setVisible(false);
    setBusy(true);
    setError("");
    setMessage("");
    const auth = createBrowserSupabase().auth;
    const address = email.trim();
    const callback = new URL("/auth/callback", window.location.origin);
    callback.searchParams.set("next", next);
    try {
      if (mode === "resend") {
        const { error } = await auth.resend({
          type: "signup",
          email: address,
          options: { emailRedirectTo: callback.href },
        });
        if (error) throw error;
        setMessage(
          "If this account is awaiting confirmation and can receive mail, check your inbox for a fresh link.",
        );
      } else if (mode === "recover") {
        callback.searchParams.set("flow", "recovery");
        const { error } = await auth.resetPasswordForEmail(address, {
          redirectTo: callback.href,
        });
        if (error) throw error;
        setMessage(
          "If this email has an account that can receive mail, check your inbox for a reset link. Use the newest email.",
        );
      } else if (mode === "register") {
        const { data, error } = await auth.signUp({
          email: address,
          password: values.get("password"),
          options: {
            data: { onboarding_status: "pending" },
            emailRedirectTo: callback.href,
          },
        });
        if (error) throw error;
        if (data.session) window.location.replace(next);
        else {
          switchMode("signin");
          setMessage(
            publicEmailEnabled
              ? "Check your inbox to confirm your email. Already confirmed? Sign in below."
              : "Check your inbox and open the confirmation link in this browser. Already confirmed? Sign in below.",
          );
        }
      } else {
        const { data, error } = await auth.signInWithPassword({
          email: address,
          password: values.get("password"),
        });
        if (error) throw error;
        window.location.replace(
          data.user?.factors?.some((f) => f.status === "verified")
            ? "/login?verify=1&next=" + encodeURIComponent(next)
            : next,
        );
      }
    } catch (err) {
      setError(err.message || "We couldn’t connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{view.title}</h1>
      <p className="auth-lede">{view.description}</p>
      {!publicEmailEnabled && mode !== "signin" && (
        <aside className="auth-access">
          <strong>
            {mode === "recover" ? "Team email recovery" : "Team registration"}
          </strong>
          <p>
            {mode === "recover"
              ? "Reset emails currently go to project team members only."
              : "Confirmation emails currently go to project team members only."}{" "}
            Everyone can import their own audio and save mixes in the{" "}
            <a href="/try">guest workspace</a>.
          </p>
        </aside>
      )}
      {message && (
        <p className="auth-status" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      )}
      <form method="post" key={mode} className="auth-form" onSubmit={submit}>
        <label>
          Email
          <input
            disabled={!ready || busy}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {usePassword && (
          <div className="auth-password">
            <label htmlFor="login-password">Password</label>
            <div className="auth-password-field">
              <input
                id="login-password"
                disabled={!ready || busy}
                type={mode === "signin" && visible ? "text" : "password"}
                name="password"
                required
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                minLength={mode === "register" ? 8 : undefined}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                aria-describedby={
                  mode === "register" ? "password-help" : undefined
                }
              />
              {mode === "signin" && (
                <button
                  type="button"
                  disabled={!ready || busy}
                  aria-label={visible ? "Hide password" : "Show password"}
                  aria-controls="login-password"
                  onClick={() => setVisible((v) => !v)}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {visible && <path d="M3 3l18 18" />}
                  </svg>
                  {visible ? "Hide" : "Show"}
                </button>
              )}
            </div>
            {mode === "register" && (
              <small id="password-help">Use at least 8 characters.</small>
            )}
          </div>
        )}
        <button className="auth-action" disabled={!ready || busy}>
          {busy ? "Please wait…" : view.action}
        </button>
      </form>
      <div className="auth-actions">
        {mode === "signin" && (message || linkError || error) && (
          <button
            className="auth-inline"
            disabled={!ready || busy}
            onClick={() => switchMode("resend")}
          >
            Request a new confirmation
          </button>
        )}
        <button
          className="auth-inline"
          disabled={!ready || busy}
          onClick={() => switchMode(mode === "signin" ? "register" : "signin")}
        >
          {mode === "signin" ? "Create an account" : "Back to sign in"}
        </button>
        {mode === "signin" && (
          <button
            className="auth-inline"
            disabled={!ready || busy}
            onClick={() => switchMode("recover")}
          >
            Forgot password?
          </button>
        )}
      </div>
    </>
  );
}
