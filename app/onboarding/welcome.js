"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocalProducerName } from "../local-profile";
import { workspaceDestination } from "../../lib/supabase/destination.js";
import { completeOnboarding } from "./complete";
import "./welcome.css";

function returnLabel(destination) {
  if (destination.startsWith("/visualizer/"))
    return "Continue to your visualizer";
  if (destination.startsWith("/account")) return "Continue to your account";
  if (destination === "/") return "Go to library";
  return destination.includes("track=")
    ? "Continue to your mix"
    : "Continue to your library";
}

export default function Welcome({ account, next, replay = false }) {
  const localProfile = useLocalProducerName(!account);
  const [step, setStep] = useState(1);
  const [draft, setName] = useState(null);
  const name = draft ?? (account ? account.displayName : localProfile.name);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const heading = useRef(null);
  const nameInput = useRef(null);
  const navigated = useRef(false);
  const destination = workspaceDestination(next);

  useEffect(() => {
    if (navigated.current) {
      if (step === 1) nameInput.current?.focus();
      else heading.current?.focus();
    }
  }, [step]);

  function changeStep(value) {
    navigated.current = true;
    setError("");
    setStep(value);
  }

  function confirmName(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter your producer name to continue.");
      nameInput.current.focus();
      return;
    }
    setName(trimmed);
    changeStep(2);
  }

  async function finish(target) {
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    setError("");
    try {
      if (account) {
        const result = await completeOnboarding(account.id, name, target);
        if (result?.error) throw new Error(result.error);
      } else {
        localProfile.saveName(name);
        window.location.replace(target);
      }
    } catch (err) {
      unstable_rethrow(err);
      setError(err.message || "We couldn’t save your profile. Try again.");
      setSaving(false);
      sending.current = false;
    }
  }

  return (
    <div className="welcome-flow">
      {replay && !saving && (
        <a className="welcome-exit" href="/">
          ← Back to library
        </a>
      )}
      <ol className="welcome-progress" aria-label="Workspace setup">
        {["Your profile", "First mix"].map((label, i) => (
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
          <form className="auth-form" onSubmit={confirmName}>
            <label>
              Producer name
              <input
                ref={nameInput}
                name="name"
                autoComplete="nickname"
                maxLength={account ? 80 : 60}
                required
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                }}
                aria-invalid={!!error}
                aria-describedby={error ? "welcome-error" : undefined}
              />
            </label>
            {error && (
              <p id="welcome-error" className="auth-alert" role="alert">
                {error}
              </p>
            )}
            <button className="auth-action">
              Continue <span aria-hidden="true">→</span>
            </button>
          </form>
        </>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1}>
            Start your first mix
          </h1>
          <p className="auth-lede">
            Add your own audio or try a beat with two mixes to compare.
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
                <small>Relay · 108 BPM · F minor</small>
              </span>
              <span className="welcome-arrow" aria-hidden="true">
                →
              </span>
            </button>
          </div>
          {error && (
            <p className="auth-alert" role="alert">
              {error}
            </p>
          )}
          {saving && (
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
              onClick={() => finish(destination)}
            >
              {returnLabel(destination)} <span aria-hidden="true">→</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
