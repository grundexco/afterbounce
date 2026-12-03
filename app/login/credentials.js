"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase/browser.js";

const views = {
  studio: {
    title: "Demo studio",
    description: "Enter the supplied password to hear the recording progress from its first melody to the final master.",
    action: "Open demo studio",
  },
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
  demoEmail,
  initialMode = "signin",
  publicEmailEnabled = false,
}) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState(demoEmail || "");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    linkError
      ? initialMode === "recover"
        ? "That reset link is invalid or has expired. Request a fresh link below."
        : "We couldn’t verify that link. Sign in or request a fresh link."
      : "",
  );
  const view = demoEmail ? views.studio : views[mode];
  const usePassword = mode === "register" || mode === "signin";
  function switchMode(target) {
    setMode(target);
    setError("");
    setMessage("");
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");
    const auth = createBrowserSupabase().auth;
    const address = demoEmail || email.trim();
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
        const { error } = await auth.signInWithPassword({
          email: address,
          password: values.get("password"),
        });
        if (error) throw error;
        window.location.replace(next);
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
            readOnly={Boolean(demoEmail)}
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {usePassword && (
          <label>
            <span id="password-label">Password</span>
            <input
              aria-labelledby="password-label"
              disabled={!ready || busy}
              type="password"
              name="password"
              required
              minLength={mode === "register" ? 8 : undefined}
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              aria-describedby={
                mode === "register" ? "password-help" : undefined
              }
            />
            {mode === "register" && (
              <small id="password-help">Use at least 8 characters.</small>
            )}
          </label>
        )}
        <button className="auth-action" disabled={!ready || busy}>
          {busy ? "Please wait…" : view.action}
        </button>
      </form>
      {!demoEmail && (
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
      )}
    </>
  );
}
