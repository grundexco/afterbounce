"use client";

import { useEffect, useState } from "react";
import ContactDetails from "./contact-details";
import { changeAccount } from "./request";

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
      await action();
    } catch (err) {
      setError(err.message || "We couldn’t save your changes. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(async () => {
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
      await changeAccount(
        account.id,
        editingPassword ? "password" : "name",
        editingPassword ? password : name,
      );
      setMessage(
        editingPassword ? "Password updated." : "Producer name saved.",
      );
      if (editingPassword) {
        setEditingPassword(false);
        window.history.replaceState(null, "", "/settings/account");
      }
    });
  }

  return (
    <>
      <h1>{editingPassword ? "Set a new password" : "Account"}</h1>
      <div className="account-summary">
        <div><small>Sign-in email</small><strong>{account.email}</strong></div>
        {!editingPassword && <a href="/profile">Edit artist profile ↗</a>}
      </div>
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
                disabled={!ready || busy}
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
                disabled={!ready || busy}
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
              disabled={!ready || busy}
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
      {!editingPassword && <>
        <ContactDetails owner={account.id} />
        <h2 className="account-security">Password & session</h2>
      </>}
      <div className="auth-actions">
        <button
          className="auth-inline"
          disabled={!ready || busy}
          onClick={() => {
            setEditingPassword(!editingPassword);
            if (editingPassword)
              window.history.replaceState(null, "", "/settings/account");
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
            run(async () => {
              await changeAccount(account.id, "signout");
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
