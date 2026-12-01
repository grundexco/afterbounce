"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase/browser.js";

export default function Settings({ account, recovery }) {
  const [editingPassword, setEditingPassword] = useState(recovery);
  const [displayName, setDisplayName] = useState(account.displayName);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action(createBrowserSupabase().auth);
    } catch (err) {
      setError(err.message || "We couldn’t save your changes. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(async (auth) => {
      const password = form.get("password");
      const name = String(form.get("name") || "").trim();
      if (editingPassword && password !== form.get("repeat")) {
        throw new Error("The passwords don’t match.");
      }
      if (!editingPassword && !name)
        throw new Error("Enter your producer name.");
      if (!editingPassword && name.length > 60 && name !== account.displayName)
        throw new Error(
          "Use up to 60 characters so your name fits on mix notes.",
        );
      const changes = editingPassword
        ? { password }
        : { data: { display_name: name } };
      const { error } = await auth.updateUser(changes);
      if (error) throw error;
      setMessage(
        editingPassword ? "Password updated." : "Producer name saved.",
      );
      if (editingPassword) {
        setEditingPassword(false);
        window.history.replaceState(null, "", "/account");
      }
    });
  }

  return (
    <>
      <a className="auth-inline" href="/">
        ← Library
      </a>
      <h1>{editingPassword ? "Set a new password" : "Account"}</h1>
      <p className="auth-lede">{account.email}</p>
      {error && (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="auth-status" role="status">
          {message}
        </p>
      )}
      <form
        method="post"
        key={String(editingPassword)}
        className="auth-form"
        onSubmit={save}
      >
        {editingPassword ? (
          <>
            <label>
              New password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={8}
                required
                aria-describedby="new-password-help"
              />
              <small id="new-password-help">Use at least 8 characters.</small>
            </label>
            <label>
              Confirm password
              <input
                type="password"
                name="repeat"
                autoComplete="new-password"
                required
              />
            </label>
          </>
        ) : (
          <label>
            Producer name
            <input
              autoComplete="nickname"
              name="name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              maxLength={60}
            />
            {displayName.length > 60 && (
              <small>
                Your existing name is saved. Mix notes display the first 60
                characters.
              </small>
            )}
          </label>
        )}
        <button className="auth-action" disabled={!ready || busy}>
          {busy
            ? "Please wait…"
            : editingPassword
              ? "Save password"
              : "Save producer name"}
        </button>
      </form>
      <div className="auth-actions">
        <button
          className="auth-inline"
          disabled={!ready || busy}
          onClick={() => {
            setEditingPassword(!editingPassword);
            setMessage("");
            setError("");
          }}
        >
          {editingPassword ? "Cancel" : "Change password"}
        </button>
        <button
          className="auth-inline"
          disabled={!ready || busy}
          onClick={() =>
            run(async (auth) => {
              const { error } = await auth.signOut({ scope: "local" });
              if (error) throw error;
              window.location.replace("/login");
            })
          }
        >
          Sign out
        </button>
      </div>
    </>
  );
}
