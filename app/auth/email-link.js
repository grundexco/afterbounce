"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase/browser.js";
import {
  confirmationDestination,
  onboardingPath,
} from "../../lib/supabase/destination.js";

const screens = {
  signup: {
    title: "Confirm your email",
    description:
      "Continue to confirm the email address for your Afterbounce account.",
    action: "Confirm and open workspace",
    missing:
      "Open the confirmation link from your email, or sign in if you’ve already confirmed.",
    expired:
      "This confirmation link has expired or was already used. Try signing in or request a fresh confirmation.",
    fallbackUrl: "/login?mode=resend",
    fallbackLabel: "Request a new confirmation",
  },
  recovery: {
    title: "Reset your password",
    description:
      "Continue to choose a new password for the account that received this email.",
    action: "Continue to new password",
    missing: "Open the reset link from your email, or request a new one below.",
    expired:
      "This reset link has expired or was already used. Request a fresh one below.",
    fallbackUrl: "/login?mode=recover",
    fallbackLabel: "Request a new reset link",
  },
};

export default function EmailLink({ kind }) {
  const text = screens[kind];
  const token = useRef("");
  const destination = useRef("/");
  const submitting = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    token.current = fragment.get("token_hash") || "";
    destination.current =
      kind === "recovery"
        ? "/settings/account?reset=1"
        : confirmationDestination(fragment.get("redirect_to"), location.origin);
    if (!token.current) setError(text.missing);
    setReady(true);
  }, [kind, text]);

  async function confirm() {
    if (!token.current || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await createBrowserSupabase().auth.verifyOtp({
        token_hash: token.current,
        type: kind,
      });
      if (error) {
        if (error.code === "otp_expired" || error.status === 403) {
          token.current = "";
          window.history.replaceState(null, "", window.location.pathname);
          setError(text.expired);
        } else {
          setError(
            "We couldn’t verify this link. Try again or request a new link.",
          );
        }
        return;
      }
      const target = destination.current;
      const needsSetup =
        kind === "signup" &&
        data.user?.user_metadata?.onboarding_status === "pending";
      window.location.replace(
        needsSetup && !target.startsWith("/onboarding?")
          ? onboardingPath(target)
          : target,
      );
    } catch {
      setError(
        "We couldn’t reach the account service. Check your connection and try again.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{text.title}</h1>
      <p className="auth-lede">{text.description}</p>
      {error && (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      )}
      {(!ready || token.current) && (
        <div className="auth-form">
          <button
            type="button"
            className="auth-action"
            disabled={!ready || busy}
            onClick={confirm}
          >
            {busy ? "Opening your account…" : text.action}
          </button>
        </div>
      )}
      <div className="auth-actions">
        <a
          className="auth-inline"
          href={
            text.fallbackUrl +
            (kind === "signup" && destination.current !== "/"
              ? "&next=" + encodeURIComponent(destination.current)
              : "")
          }
        >
          {text.fallbackLabel}
        </a>
        {kind === "signup" && (
          <a
            className="auth-inline"
            href={"/login?next=" + encodeURIComponent(destination.current)}
          >
            Back to sign in
          </a>
        )}
      </div>
    </>
  );
}
