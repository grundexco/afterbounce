"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "../lib/supabase/browser.js";
import { signOutEvent } from "./account/request";
import AuthShell from "./login/auth-shell";

// A workspace may stay open while its producer signs out or switches accounts
// in another tab. Unmount the previous owner's tracks and stop playback.
export default function PrivateSession({ accountId, children }) {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    const { auth } = createBrowserSupabase();
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || session?.user?.id !== accountId) {
        setClosed(true);
      }
    });
    const restore = (event) => {
      if (event.persisted) window.location.reload();
    };
    const checkVisibleSession = async () => {
      if (document.visibilityState !== "visible") return;
      const result = await auth.getSession();
      if (!result.error && result.data.session?.user?.id !== accountId)
        setClosed(true);
    };
    const otherTab = (event) => {
      if (event.key !== signOutEvent || !event.newValue) return;
      try {
        if (JSON.parse(event.newValue).accountId === accountId) setClosed(true);
      } catch {
        // Ignore unrelated or malformed browser storage.
      }
    };
    document.addEventListener("visibilitychange", checkVisibleSession);
    window.addEventListener("storage", otherTab);
    window.addEventListener("pageshow", restore);
    return () => {
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", checkVisibleSession);
      window.removeEventListener("storage", otherTab);
      window.removeEventListener("pageshow", restore);
    };
  }, [accountId]);

  if (closed)
    return (
      <AuthShell>
        <h1>Workspace closed</h1>
        <p className="auth-lede">
          Your account session changed. Open the library to continue with your
          current account.
        </p>
        <a className="auth-inline" href="/">
          Open library
        </a>
      </AuthShell>
    );
  return children;
}
