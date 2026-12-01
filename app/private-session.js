"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "../lib/supabase/browser.js";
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
    window.addEventListener("pageshow", restore);
    return () => {
      data.subscription.unsubscribe();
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
