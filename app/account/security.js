"use client";
import { useState, useEffect } from "react";
import { createBrowserSupabase } from "../../lib/supabase/browser";
import { changeAccount } from "./request";
import "./security.css";
function Code({ verify, busy }) {
  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        verify(new FormData(e.currentTarget).get("code"));
        e.currentTarget.reset();
      }}
    >
      <label>
        Authenticator code
        <input
          required
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="6 digits"
        />
      </label>
      <button disabled={busy} className="auth-action">
        {busy ? "Checking…" : "Verify code"}
      </button>
    </form>
  );
}
async function verifyCode(mfa, id, code) {
  const { error } = await mfa.challengeAndVerify({ factorId: id, code });
  if (error)
    throw new Error(
      "Code not accepted. Check your authenticator and try a fresh code.",
    );
}
export function SignInChallenge({ next }) {
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function verify(code) {
    wait(true);
    fail("");
    try {
      const { auth } = createBrowserSupabase(),
        { data, error } = await auth.mfa.listFactors();
      if (error || !data?.totp?.length)
        throw new Error("Please sign in again to verify your account.");
      await verifyCode(auth.mfa, data.totp[0].id, code);
      location.replace(next);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h1>Verify sign-in</h1>
      <p className="auth-lede">Enter the code from your authenticator app.</p>
      <Code verify={verify} busy={busy} />
      {error && <p role="alert">{error}</p>}
      <button
        className="auth-inline"
        disabled={busy}
        onClick={async () => {
          await createBrowserSupabase().auth.signOut({ scope: "local" });
          location.replace("/login");
        }}
      >
        Return to sign in
      </button>
    </>
  );
}
export default function Security({ accountId }) {
  const [busy, wait] = useState(false),
    [active, set] = useState(null),
    [setup, start] = useState(null),
    [message, say] = useState(""),
    [error, fail] = useState("");
  async function run(fn) {
    if (busy) return;
    wait(true);
    fail("");
    say("");
    try {
      const { auth } = createBrowserSupabase();
      const { data, error } = await auth.getUser();
      if (error || data.user?.id !== accountId)
        throw Error("Sign in again to continue.");
      await fn(auth.mfa);
    } catch (e) {
      fail(e.message || "Account service unavailable.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run(async (mfa) => {
      const { data, error } = await mfa.listFactors();
      if (error) throw error;
      set(data.totp[0]?.id || "");
    });
  }, [accountId]);
  async function enroll(mfa) {
    const { data, error } = await mfa.enroll({
      factorType: "totp",
      issuer: "Afterbounce",
      friendlyName: "Afterbounce " + Date.now(),
    });
    if (error)
      throw Error(
        "Authenticator setup is unavailable. Your sign-in has not changed.",
      );
    start(data);
  }
  async function remove(mfa, id) {
    const { error } = await mfa.unenroll({ factorId: id });
    if (error)
      throw Error(
        "Could not remove this authenticator. Verify your session and try again.",
      );
    start(null);
    set("");
  }
  return (
    <section className="security-panel">
      <h2>Two-step verification</h2>
      {active ? (
        <>
          <p>
            An authenticator is connected. Keep access to it when changing
            devices.
          </p>
          <button
            className="button"
            disabled={busy}
            onClick={() => {
              if (confirm("Remove this authenticator from your account?"))
                run(async (mfa) => {
                  await remove(mfa, active);
                  say("Authenticator removed.");
                });
            }}
          >
            Remove authenticator
          </button>
        </>
      ) : setup ? (
        <>
          <p>
            Scan this QR code in your authenticator. Keep a secure backup in
            your password manager. Losing the authenticator can lock you out.
          </p>
          <img
            src={setup.totp.qr_code}
            alt="Authenticator setup QR code"
            width={196}
            height={196}
          />
          <details>
            <summary>Manual setup key</summary>
            <code>{setup.totp.secret}</code>
          </details>
          <Code
            busy={busy}
            verify={(code) =>
              run(async (mfa) => {
                await verifyCode(mfa, setup.id, code);
                set(setup.id);
                start(null);
                say("Two-step verification enabled.");
              })
            }
          />
          <button
            className="button"
            disabled={busy}
            onClick={() => run((mfa) => remove(mfa, setup.id))}
          >
            Cancel setup
          </button>
        </>
      ) : (
        <>
          <p>
            Require a six-digit authenticator code when signing in to
            Afterbounce.
          </p>
          <button
            className="button"
            disabled={busy || active === null}
            onClick={() => run(enroll)}
          >
            Set up authenticator
          </button>
        </>
      )}
      <h2>Other devices</h2>
      <p>
        End other sessions. An already-issued access token can remain valid
        until it expires.
      </p>
      <button
        className="button"
        disabled={busy}
        onClick={() => {
          if (
            confirm("Sign out all other devices? This device stays signed in.")
          )
            run(async () => {
              await changeAccount(accountId, "others");
              say(
                "Other devices signed out. Existing access tokens expire on their usual schedule.",
              );
            });
        }}
      >
        Sign out other devices
      </button>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
