"use client";

import { useEffect, useId, useRef, useState } from "react";
import { changeAccount } from "./account/request";
import "./account-menu.css";

function MenuIcon({ name }) {
  const paths = {
    profile: (
      <>
        <circle cx="12" cy="8" r="3.25" />
        <path d="M5.5 20v-2a6.5 6.5 0 0 1 13 0v2" />
      </>
    ),
    shared: (
      <>
        <path d="m9.5 14.5 5-5m-6.9 3-1.2 1.2a3.8 3.8 0 0 0 5.4 5.4l3.1-3.1m1.5-4.5 1.2-1.2a3.8 3.8 0 0 0-5.4-5.4L9.1 8" />
      </>
    ),
    guide: (
      <>
        <path d="M3 5.5c3.3-1.3 6.2-1 9 1 2.8-2 5.7-2.3 9-1v13c-3.3-1.3-6.2-1-9 1-2.8-2-5.7-2.3-9-1zM12 7v12" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="m10 3 4 0 .6 2.1 2 .9 1.9-.9 2.2 3.8-1.7 1.6v2.8l1.7 1.5-2.2 3.8-2-.8-2 .9L14 21h-4l-.5-2.3-2-.8-2 .8-2.2-3.8L5 13.3v-2.7L3.3 9l2.2-3.8 2 .8 2-.9Z" />
      </>
    ),
    demo: (
      <>
        <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
        <rect x="3.5" y="12" width="3.8" height="7" rx="1.8" />
        <rect x="16.7" y="12" width="3.8" height="7" rx="1.8" />
      </>
    ),
    logout: (
      <>
        <path d="M10 4H5v16h5m -1-8h12m-4-4 4 4-4 4" />
      </>
    ),
  };
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export default function AccountMenu({
  position,
  account,
  name,
  guest,
  canSignIn,
  onClearGuest,
  onShared,
  onNavigate,
  allowSignOut,
  onSignedOut,
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const root = useRef(null),
    trigger = useRef(null),
    panel = useRef(null);
  const lastOnOpen = useRef(false);
  const id = useId();
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase();
  const avatar = (
    <span className="identity-avatar" aria-hidden="true">
      {initials}
    </span>
  );

  useEffect(() => {
    if (!open) return;
    const items = panel.current.querySelectorAll('[role="menuitem"]');
    items[lastOnOpen.current ? items.length - 1 : 0]?.focus();
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function resized() {
      if (!trigger.current?.getClientRects().length) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("resize", resized);
    };
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function openAt(last = false) {
    lastOnOpen.current = last;
    setError("");
    setOpen(true);
  }
  function menuKeys(event) {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      close();
      return;
    }
    if (event.key === " " && event.target.matches("a[role=menuitem]")) {
      event.preventDefault();
      event.target.click();
      return;
    }
    const items = [
      ...panel.current.querySelectorAll('[role="menuitem"]:not(:disabled)'),
    ];
    const index = items.indexOf(document.activeElement);
    const target = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      items[target]?.focus();
    }
  }
  async function signOut() {
    if (busy || !allowSignOut()) return;
    setBusy(true);
    try {
      await changeAccount(account.id, "signout");
      onSignedOut();
      window.location.replace("/login");
    } catch (err) {
      setError(
        err.message ||
          "Couldn’t sign out. Check your connection and try again.",
      );
      setBusy(false);
    }
  }
  const item = { className: "identity-item", role: "menuitem", tabIndex: -1 };
  return (
    <div ref={root} className={"identity-menu " + position}>
      <button
        type="button"
        ref={trigger}
        className="identity-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={"Account menu for " + name}
        onClick={() => (open ? close() : openAt())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openAt(e.key === "ArrowUp");
          }
        }}
      >
        {avatar}
        <span className="identity-label">
          <strong>{name}</strong>
          <small>
            {account
              ? "Producer"
              : guest
                ? "Guest workspace"
                : "Local workspace"}
          </small>
        </span>
        <svg
          className="identity-chevron"
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
        >
          <path
            d="m4 6 4-4 4 4m-8 4 4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <div className="identity-panel">
          <div className="identity-head">
            {avatar}
            <span className="identity-label">
              <strong>{name}</strong>
              <small>
                {account?.email ||
                  (guest ? "Saved in this browser" : "On this Mac")}
              </small>
            </span>
          </div>
          <div
            role="menu"
            aria-label="Account actions"
            ref={panel}
            id={id}
            onKeyDown={menuKeys}
          >
            <div className="identity-group" role="none">
              {
                <a
                  {...item}
                  href={guest ? "/profile?guest=1" : "/profile"}
                  onClick={onNavigate}
                >
                  <MenuIcon name="profile" />
                  <span>Producer profile</span>
                </a>
              }
              {guest && canSignIn && (
                <a {...item} href="/login?mode=register" onClick={onNavigate}>
                  <MenuIcon name="profile" />
                  <span>Create an account</span>
                </a>
              )}
              <a
                {...item}
                href={
                  guest ? "/settings/appearance?guest=1" : "/settings/account"
                }
                onClick={onNavigate}
              >
                <MenuIcon name="settings" />
                <span>Settings</span>
              </a>
              {!guest && (
                <button
                  {...item}
                  onClick={() => {
                    close();
                    onShared();
                  }}
                >
                  <MenuIcon name="shared" />
                  <span>Shared tracks</span>
                </button>
              )}
            </div>
            <div className="identity-group" role="none">
              {!guest && (
                <a {...item} href="/onboarding?replay=1" onClick={onNavigate}>
                  <MenuIcon name="guide" />
                  <span>Getting started</span>
                </a>
              )}
              {guest && canSignIn && (
                <a {...item} href="/login" onClick={onNavigate}>
                  <MenuIcon name="logout" />
                  <span>Sign in</span>
                </a>
              )}
              {guest && (
                <button
                  {...item}
                  onClick={() => {
                    close();
                    onClearGuest();
                  }}
                >
                  <MenuIcon name="demo" />
                  <span>Clear guest workspace</span>
                </button>
              )}
              {account && (
                <button {...item} disabled={busy} onClick={signOut}>
                  <MenuIcon name="logout" />
                  <span>{busy ? "Signing out…" : "Sign out"}</span>
                </button>
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="identity-error">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
