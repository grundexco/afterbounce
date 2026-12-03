"use client";

import { useEffect, useRef, useState } from "react";
import { copyGuestTrack } from "../../lib/guest-copy-client.mjs";
import { readGuestCopySnapshot } from "../../lib/guest-library.mjs";
import { uuidPattern } from "../../lib/hosted-validation.mjs";

const count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
function copiedPath(receipt) {
  return "/?" + new URLSearchParams({ track: receipt.trackId, mix: receipt.versionId });
}

function MixHistory({ track }) {
  const mixes = track.versions;
  const notes = mixes.reduce((sum, mix) => sum + mix.comments.length, 0);
  const recipes = mixes.reduce((sum, mix) => sum + mix.visualizers.length, 0);
  return (
    <section className="copy-sheet" aria-labelledby="copy-track-title">
      <h2 id="copy-track-title">{track.title}</h2>
      <p>{[count(mixes.length, "mix", "mixes"), count(notes, "note"), ...(recipes ? [count(recipes, "visualizer")] : [])].join(" · ")}</p>
      <ol aria-label="Mix history, oldest first">
        {mixes.slice().reverse().map((mix, i) => (
          <li key={mix.id}>
            <span className="copy-number" aria-label={"Version " + (i + 1)}>V{i + 1}</span>
            <span>{mix.label}<small>{mix.filename}</small></span>
            <small className="copy-mix-detail">
              {mix.id === track.current_version_id && <strong>Latest</strong>}
              {count(mix.comments.length, "note")}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function CopyConfirmation({ trackId, account, guestPath }) {
  const [snapshot, setSnapshot] = useState(null);
  const [existing, setExisting] = useState(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [progress, setProgress] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const transfer = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function review() {
      try {
        const response = await fetch("/api/guest-copy/" + trackId + "?accountId=" + encodeURIComponent(account.id), {
          cache: "no-store", signal,
        });
        const status = await response.json().catch(() => null);
        if (!response.ok || typeof status?.alreadyCopied !== "boolean")
          throw new Error(status?.error || "Your library could not be checked.");
        if (status.alreadyCopied) {
          if (!uuidPattern.test(status.trackId) || !uuidPattern.test(status.versionId))
            throw new Error("The saved track could not be confirmed.");
          if (!signal.aborted) setExisting(status);
          return;
        }
        const reviewed = await readGuestCopySnapshot(trackId);
        if (!signal.aborted) setSnapshot(reviewed);
      } catch (err) {
        if (signal.aborted) return;
        if (err.status === 404) setMissing(true);
        else setError(err instanceof TypeError
          ? "Couldn’t reach your library. Check your connection and try again."
          : err.message || "Your guest track could not be opened.");
      }
    }
    review();
    return () => {
      controller.abort();
      transfer.current?.abort();
    };
  }, [trackId, account.id, attempt]);

  async function confirm() {
    if (!snapshot || transfer.current) return;
    const controller = new AbortController();
    transfer.current = controller;
    const { signal } = controller;
    setError("");
    try {
      const result = await copyGuestTrack({
        accountId: account.id, trackId, snapshot, signal,
        onProgress: (value) => { if (!signal.aborted) setProgress(value); },
      });
      if (!signal.aborted) window.location.assign(copiedPath(result));
    } catch (err) {
      if (!signal.aborted) {
        setError(err instanceof TypeError
          ? "The connection was interrupted. Retry to continue with the same private copy."
          : err.message || "The copy was interrupted. Try again to continue.");
        setProgress(null);
        transfer.current = null;
      }
    }
  }
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <a className="auth-wordmark" href="/" aria-label="Afterbounce home">afterbounce<span>.</span></a>
      </header>
      <main className="guest-copy-main">
        <h1>{existing ? "Already in your library" : missing ? "Guest track unavailable" : "Copy to your private library"}</h1>
        <p className="copy-account">Signed in as <strong>{account.email || account.displayName}</strong></p>
        {existing ? (
          <>
            <p>This account already has a copy. Open it to listen, review notes or manage sharing.</p>
            <a className="button primary" href={copiedPath(existing)}>Open copied track</a>
          </>
        ) : missing ? (
          <p>Open this track in the browser and profile where you saved it. Guest recordings live on that device.</p>
        ) : snapshot ? (
          <>
            <MixHistory track={snapshot.track} />
            <p>Your original stays in this browser. The copy is private until you enable a listening link.</p>
            {error && <p role="alert" className="copy-error">{error}</p>}
            <button type="button" className="button primary" onClick={confirm} disabled={!!progress}>
              {progress ? "Copying…" : error ? "Retry copy" : "Copy to my library"}
            </button>
            <p role="status" className="copy-progress">{progress && (progress.phase === "finalizing" ?
              "Saving mix history…" : "Copying mix " + (progress.completed + 1) + " of " + progress.total + "…")}</p>
          </>
        ) : error ? (
          <>
            <p role="alert" className="copy-error">{error}</p>
            <button type="button" className="button secondary" onClick={() => { setError(""); setAttempt(attempt + 1); }}>
              Check again
            </button>
          </>
        ) : (
          <p role="status">Checking your library…</p>
        )}
        <a href={missing ? "/try" : guestPath} className="copy-back">{missing ? "Back to guest library" : "Back to guest track"}</a>
      </main>
      <footer className="auth-footer">Made for MIS325.</footer>
    </div>
  );
}
