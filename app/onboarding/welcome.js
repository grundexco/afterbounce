"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocalProducerName } from "../local-profile";
import { workspaceDestination } from "../../lib/supabase/destination.js";
import { replayBackLabel, replayReturnHref } from "../../lib/welcome-return.mjs";
import { completeOnboarding, leaveOnboarding } from "./complete";
import "./welcome.css";

function returnLabel(destination) {
  if (destination.startsWith("/visualizer/"))
    return "Continue to your visualizer";
  if (destination.startsWith("/profile")) return "Continue to your profile";
  if (destination.startsWith("/settings/")) return "Continue to settings";
  if (destination.startsWith("/account")) return "Continue to your account";
  if (destination === "/") return "Go to library";
  return destination.includes("track=")
    ? "Continue to your mix"
    : "Continue to your library";
}

export default function Welcome({ account, next, workspace, replay = false }) {
  const localProfile = useLocalProducerName(!account);
  const [step, setStep] = useState(1);
  const [ready, setReady] = useState(false);
  const [draft, setName] = useState(null);
  const name = draft ?? (account ? account.displayName : localProfile.name);
  const keepAccountName =
    replay && !!account && name.trim() === account.displayName;
  const longAccountName = replay && account?.displayName.length > 60;
  const [error, setError] = useState("");
  const [request, setRequest] = useState(null);
  const saving = Boolean(request);
  const [nameError, setNameError] = useState("");
  const sending = useRef(false);
  const heading = useRef(null);
  const nameInput = useRef(null);
  const navigated = useRef(false);
  const destination = workspaceDestination(next);
  const returnTo = replay ? replayReturnHref(destination, workspace) : destination;
  const reviewingGuestTrack = destination.startsWith("/guest-copy/");

  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (navigated.current) {
      if (step === 1) nameInput.current?.focus();
      else heading.current?.focus();
    }
  }, [step]);

  function changeStep(value) {
    navigated.current = true;
    setError("");
    setNameError("");
    setStep(value);
  }

  function confirmName(event) {
    event.preventDefault();
    if (sending.current) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Enter your producer name to continue.");
      nameInput.current.focus();
      return;
    }
    if (trimmed.length > 60 && !keepAccountName) {
      setNameError("Use 60 characters or fewer for your producer name.");
      nameInput.current.focus();
      return;
    }
    setName(trimmed);
    changeStep(2);
  }

  async function run(kind, action) {
    if (sending.current) return;
    sending.current = true;
    setRequest(kind);
    setError("");
    try {
      const result = await action();
      if (!result?.error) return;
      setError(result.error);
    } catch (err) {
      unstable_rethrow(err);
      setError("Couldn’t reach your workspace. Try again.");
    }
    setRequest(null);
    sending.current = false;
  }

  function finish(target) {
    return run("save", () => {
      if (account)
        return completeOnboarding(
          account.id,
          keepAccountName ? null : name,
          target,
        );
      try {
        localProfile.saveName(name);
      } catch (err) {
        return { error: err.message };
      }
      window.location.replace(target);
    });
  }

  return (
    <div className="welcome-flow">
      {replay && !saving && (
        <a className="welcome-exit" href={returnTo}>
          ← Back to {replayBackLabel(destination)}
        </a>
      )}
      {account?.onboardingPending && !replay && (
        <button
          className="welcome-exit"
          type="button"
          disabled={saving}
          onClick={() => run("signout", () => leaveOnboarding(account.id))}
        >
          {request === "signout" ? "Signing out…" : "Sign out"}
        </button>
      )}
      <ol className="welcome-progress" aria-label="Workspace setup">
        {["Your profile", reviewingGuestTrack ? "Guest track" : "First mix"].map((label, i) => (
          <li
            key={label}
            aria-current={step === i + 1 ? "step" : undefined}
            data-reached={step >= i + 1}
          >
            <span>{label}</span>
          </li>
        ))}
      </ol>
      {step === 1 ? (
        <>
          <h1>Set your producer name</h1>
          <p className="auth-lede">
            Use the name you want on your mix notes. You can change it in your
            profile.
          </p>
          <form method="post" className="auth-form" onSubmit={confirmName}>
            <label>
              Producer name
              <input
                ref={nameInput}
                name="name"
                autoComplete="nickname"
                maxLength={60}
                disabled={!ready || saving}
                required
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError("");
                }}
                aria-invalid={!!nameError}
                aria-describedby={
                  [
                    longAccountName && "welcome-name-help",
                    nameError && "welcome-error",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
              />
            </label>
            {longAccountName && (
              <small id="welcome-name-help">
                You can keep your existing name. Mix notes use its first 60
                characters.
              </small>
            )}
            {nameError && (
              <p id="welcome-error" className="auth-alert" role="alert">
                {nameError}
              </p>
            )}
            <button className="auth-action" disabled={!ready || saving}>
              Continue <span aria-hidden="true">→</span>
            </button>
          </form>
        </>
      ) : reviewingGuestTrack ? (
        <>
          <h1 ref={heading} tabIndex={-1}>Bring your guest track with you</h1>
          <p className="auth-lede">
            Finish setting up your profile, then review the mixes and notes
            before copying them to your private library.
          </p>
          <button className="auth-action" type="button" disabled={saving} onClick={() => finish(destination)}>
            Review guest track <span aria-hidden="true">→</span>
          </button>
          {request === "save" && <p className="auth-status" role="status">Saving your profile…</p>}
          <div className="welcome-nav">
            <button type="button" disabled={saving} onClick={() => changeStep(1)}>Back</button>
          </div>
        </>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1}>
            Start your first mix
          </h1>
          <p className="auth-lede">
            Pick your own audio or start with the drum arrangement from Melody to master. You can
            add a revision after saving the track.
          </p>
          <div
            className="welcome-start"
            aria-label="Choose how to start"
            role="group"
            aria-busy={saving}
          >
            <button
              type="button"
              className="welcome-choice"
              disabled={saving}
              onClick={() => finish("/?start=upload")}
            >
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 15V3m-4.5 4.5L12 3l4.5 4.5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
              </svg>
              <span>
                <strong>Upload a mix</strong>
                <small>Choose an audio file from your device</small>
              </span>
              <span className="welcome-arrow" aria-hidden="true">
                →
              </span>
            </button>
            <button
              type="button"
              className="welcome-choice"
              disabled={saving}
              onClick={() => finish("/?start=demo")}
            >
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="3" />
                <path
                  d="M5.7 11.6a6.4 6.4 0 0 1 5.9-5.9"
                  strokeLinecap="round"
                />
              </svg>
              <span>
                <strong>Try the demo beat</strong>
                <small>Melody to master · 20-second excerpt</small>
              </span>
              <span className="welcome-arrow" aria-hidden="true">
                →
              </span>
            </button>
          </div>
          {request === "save" && (
            <p className="auth-status" role="status">
              Saving your profile…
            </p>
          )}
          <div className="welcome-nav">
            <button
              type="button"
              disabled={saving}
              onClick={() => changeStep(1)}
            >
              Back
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => finish(returnTo)}
            >
              {returnLabel(destination)} <span aria-hidden="true">→</span>
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
