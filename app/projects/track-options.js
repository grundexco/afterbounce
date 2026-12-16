"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";

// The menu targets its own row. Opening another song's options must not
// select that track, interrupt the player or discard the current position.
export default function TrackOptions({
  track,
  version,
  guest,
  real,
  edit,
  enqueue,
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId(),
    trigger = useRef(null),
    panel = useRef(null);
  function dismiss() {
    setExpanded(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!expanded) return;
    const anchor = trigger.current,
      menu = panel.current;
    menu.showPopover?.();
    function position() {
      const r = anchor.getBoundingClientRect(),
        edge = 10,
        gap = 6;
      if (r.bottom < 0 || r.top > innerHeight) {
        setExpanded(false);
        return;
      }
      const below = innerHeight - r.bottom - edge - gap,
        above = r.top - edge - gap;
      const up = below < menu.scrollHeight && above > below;
      menu.style.maxHeight = Math.max(90, up ? above : below) + "px";
      menu.style.left =
        Math.max(
          edge,
          Math.min(
            r.right - menu.offsetWidth,
            innerWidth - menu.offsetWidth - edge,
          ),
        ) + "px";
      menu.style.top =
        Math.max(edge, up ? r.top - menu.offsetHeight - gap : r.bottom + gap) +
        "px";
    }
    const outside = (e) => {
      if (!anchor.contains(e.target) && !menu.contains(e.target))
        setExpanded(false);
    };
    position();
    menu.querySelector("button")?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [expanded]);
  function navigate(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      dismiss();
      return;
    }
    const items = [...panel.current.querySelectorAll("button,a")];
    const current = items.indexOf(document.activeElement);
    const key = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (typeof key === "number") {
      e.preventDefault();
      items[(key + items.length) % items.length].focus();
    }
  }
  function open(mode) {
    dismiss();
    edit(mode, track, version);
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="row-more"
        aria-label={"Options for " + track.title}
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onClick={() => setExpanded(!expanded)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setExpanded(true);
          }
          if (e.key === "Escape") dismiss();
        }}
      >
        •••
      </button>
      {expanded && (
        <div
          className="track-options"
          ref={panel}
          popover="manual"
          id={id}
          role="group"
          aria-label={"Track actions for " + track.title}
          onKeyDown={navigate}
        >
          <div className="studio-list">
            <button
              onClick={() => {
                dismiss();
                enqueue(version);
              }}
            >
              Add {version.label} to queue
            </button>
            <button onClick={() => open("rename-track")}>Rename track</button>
            <button onClick={() => open("details")}>Edit track details</button>
            <button onClick={() => open("revision")}>Add a version</button>
            <button onClick={() => open("move")}>Move to project</button>
            <a
              href={
                guest ? version.url : "/api/audio/" + version.id + "?download=1"
              }
              download={version.filename}
              onClick={dismiss}
            >
              Download audio
            </a>
            {!guest && (
              <a
                href={
                  "/?" +
                  new URLSearchParams({
                    track: track.id,
                    mix: version.id,
                    view: "all",
                  })
                }
              >
                Track details &amp; saved edits ↗
              </a>
            )}
            {real && (
              <button className="detach-track" onClick={() => open("remove")}>
                Remove from project
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
