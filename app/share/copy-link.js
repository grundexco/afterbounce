"use client";

import { useEffect, useRef, useState } from "react";
import { Glyph } from "../projects/controls";

export default function ShareLink({ href, busy, compact = false }) {
  const input = useRef(null);
  const reset = useRef(null);
  const [state, setState] = useState("idle");
  useEffect(() => () => clearTimeout(reset.current), []);

  useEffect(() => {
    if (state === "manual") {
      input.current.focus();
      input.current.select();
    }
  }, [state]);

  async function copy() {
    clearTimeout(reset.current);
    setState("copying");
    try {
      await navigator.clipboard.writeText(href);
      if (!input.current) return;
      setState("copied");
      reset.current = setTimeout(() => setState("idle"), 2500);
    } catch {
      if (!input.current) return;
      setState("manual");
    }
  }

  return (
    <>
      <input
        ref={input}
        hidden={compact && state !== "manual"}
        value={href}
        readOnly
        aria-label="Share link"
        onFocus={(e) => e.target.select()}
      />
      {state === "manual" && (
        <p role="alert">Link selected. Use your device’s Copy command.</p>
      )}
      <div className={compact ? "link-copy" : "share-options"}>
        <button
          type="button"
          className="ink-btn"
          onClick={copy}
          disabled={busy || state === "copying"}
          aria-live="polite"
          aria-atomic="true"
        >
          {state === "copied" ? (
            <>
              <Glyph name="check" /> Copied
            </>
          ) : state === "copying" ? (
            "Copying…"
          ) : (
            "Copy link"
          )}
        </button>
        {!compact && (
          <a href={href} target="_blank" rel="noreferrer">
            Open link ↗
          </a>
        )}
      </div>
    </>
  );
}
