"use client";

import { useEffect, useRef, useState } from "react";
import "./listening-link.css";

export default function ListeningLinkActions({ hosted, token, title, project = false, mix = null, at = null }) {
  const input = useRef(null);
  const sharing = useRef(false);
  const [message, setMessage] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const query = new URLSearchParams();
  if (!project && mix) {
    query.set("mix", mix);
    if (Number.isFinite(at)) query.set("at", String(at));
  }
  const path = (project ? "/listen/" : "/share/") + encodeURIComponent(token) + (query.size ? "?" + query : "");
  useEffect(() => setMessage(""), [path]);
  const openLabel = project ? "Open project player" : "Open track";
  const url = origin ? new URL(path, origin).href : "";
  const payload = { title, url };
  const showShare = hosted && Boolean(url) && typeof navigator.share === "function" &&
    (!navigator.canShare || navigator.canShare(payload));

  async function share() {
    if (sharing.current) return;
    sharing.current = true;
    setMessage("");
    try {
      await navigator.share(payload);
    } catch (error) {
      if (error?.name !== "AbortError") {
        setMessage("Your device couldn’t open sharing. Use Copy link.");
      }
    } finally {
      sharing.current = false;
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Listening link copied.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setMessage("Link selected. Use your device’s Copy command.");
    }
  }

  return (
    <div className="listening-link">
      <label className="field">
        Listening link
        <input ref={input} type="text" readOnly value={url} onFocus={(event) => event.target.select()} />
      </label>
      <div className="listening-link-actions">
        {showShare && (
          <button className="button primary" onClick={share}>
            <span className="device-share-icon" aria-hidden="true" />
            Share link…
          </button>
        )}
        <button className={"button " + (showShare ? "secondary" : "primary")} onClick={copy} disabled={!url}>
          <span className="copy-link-icon" aria-hidden="true" />
          Copy link
        </button>
        <a className="button quiet" href={path} target="_blank" rel="noreferrer" title={openLabel + " in a new tab"}>
          {openLabel}
        </a>
      </div>
      <p className="listening-link-status" role="status">{message}</p>
      <a href="/settings/links" className="text-button">Manage all links →</a>
    </div>
  );
}
