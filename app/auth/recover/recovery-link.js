"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "../../../lib/supabase/browser.js";

export default function RecoveryLink() {
  const token = useRef("");
  const submitting = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    token.current = fragment.get("token_hash") || "";
    if (!token.current) setError("Open the reset link from your email, or request a new one below.");
    setReady(true);
  }, []);

  async function confirm() {
    if (!token.current || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await createBrowserSupabase().auth.verifyOtp({
        token_hash: token.current,
        type: "recovery",
      });
      if (error) {
        if (error.code === "otp_expired" || error.status === 403) {
          token.current = "";
          window.history.replaceState(null, "", "/auth/recover");
          setError("This reset link has expired or was already used. Request a fresh one below.");
        } else {
          setError("We couldn’t verify this link. Try again or request a new link.");
        }
        return;
      }
      window.location.replace("/settings/account?reset=1");
    } catch {
      setError("We couldn’t reach the account service. Check your connection and try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Reset your password</h1>
      <p className="auth-lede">Continue to choose a new password for the account that received this email.</p>
      {error && <p className="auth-alert" role="alert">{error}</p>}
      {(!ready || token.current) && (
        <div className="auth-form">
          <button type="button" className="auth-action" disabled={!ready || busy} onClick={confirm}>
            {busy ? "Opening your account…" : "Continue to new password"}
          </button>
        </div>
      )}
      <div className="auth-actions">
        <a className="auth-inline" href="/login?mode=recover">Request a new reset link</a>
      </div>
    </>
  );
}
