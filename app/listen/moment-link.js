"use client";

import { useEffect, useRef, useState } from "react";
import { preciseTime } from "../../lib/hook-range";
import { projectMomentLink } from "../../lib/project-moment.mjs";

export default function MomentLink({ trackId, mix, getTime }) {
  const [copied, setCopied] = useState(null);
  const [fallback, setFallback] = useState("");
  const input = useRef(null);
  const focusOrigin = useRef(null);
  const latest = useRef(0);
  useEffect(() => {
    if (fallback && document.activeElement === focusOrigin.current) {
      input.current?.focus();
      input.current?.select();
    }
  }, [fallback]);

  async function copy() {
    const request = ++latest.current;
    const { href, seconds } = projectMomentLink(window.location.href, trackId, mix, getTime());
    focusOrigin.current = document.activeElement;
    try {
      await navigator.clipboard.writeText(href);
      if (latest.current === request) {
        setFallback("");
        setCopied(seconds);
      }
    } catch {
      if (latest.current === request) {
        setCopied(null);
        setFallback(href);
        if (input.current?.value === href && document.activeElement === focusOrigin.current) {
          input.current.focus();
          input.current.select();
        }
      }
    }
  }

  return (
    <div className="listen-moment">
      <button type="button" className="listen-moment-copy" onClick={copy}>Copy link to this moment</button>
      <span className="listen-moment-status" role="status">
        {copied !== null ? "Link copied · " + preciseTime(copied) : fallback ? "Use your device’s Copy command." : ""}
      </span>
      {fallback && <label className="listen-moment-field">Moment link
        <input ref={input} type="text" readOnly value={fallback} onFocus={event => event.currentTarget.select()} />
      </label>}
    </div>
  );
}
