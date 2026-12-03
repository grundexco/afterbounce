"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatCueTime } from "../../lib/review-queue.mjs";
import "./project-order-editor.css";

function sameOrder(a, b) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export default function ProjectOrderEditor({ Dialog, project, tracks, saveOrder, reloadOrder, onSaved, onClose }) {
  // Keep the starting snapshot across polls. A concurrent save requires an explicit reload.
  const [original, setOriginal] = useState(project.track_ids);
  const [order, setOrder] = useState(original);
  const [pending, setPending] = useState("");
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const focusAfterMove = useRef(null);
  const focusAfterReload = useRef(null);
  const orderList = useRef(null);
  const cancelButton = useRef(null);
  const mounted = useRef(false);
  const tracksById = useMemo(() => new Map(tracks.map(track => [track.id, track])), [tracks]);
  const stale = conflict || !sameOrder(original, project.track_ids);
  const missing = order.some(id => !tracksById.has(id));
  const locked = !!pending || stale || missing;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useLayoutEffect(() => {
    if (!focusAfterMove.current) return;
    focusAfterMove.current.focus();
    focusAfterMove.current.scrollIntoView({ block: "nearest" });
    focusAfterMove.current = null;
  }, [order]);

  useLayoutEffect(() => {
    if (pending || !focusAfterReload.current) return;
    const origin = focusAfterReload.current;
    focusAfterReload.current = null;
    // Preserve deliberate keyboard navigation while the refresh was in flight.
    if (document.activeElement !== origin && document.activeElement !== document.body) return;
    const target = orderList.current?.querySelector('button[aria-disabled="false"]') || cancelButton.current;
    target?.focus();
  }, [order, pending]);

  function move(index, offset, button) {
    const destination = index + offset;
    if (locked || destination < 0 || destination >= order.length) return;
    const next = order.slice();
    [next[index], next[destination]] = [next[destination], next[index]];
    focusAfterMove.current = button;
    setOrder(next);
    setError("");
    setAnnouncement(`${tracksById.get(order[index]).title}, position ${destination + 1} of ${order.length}.`);
  }

  async function reload() {
    const origin = document.activeElement;
    setPending("reload");
    setError("");
    try {
      const latest = await reloadOrder();
      if (!mounted.current) return;
      focusAfterReload.current = origin;
      setOriginal(latest);
      setOrder(latest);
      setConflict(false);
      setAnnouncement("Current project order loaded.");
    } catch (err) {
      if (mounted.current) setError(err.message);
    } finally {
      if (mounted.current) setPending("");
    }
  }

  async function save() {
    if (locked || sameOrder(order, original)) return;
    setPending("save");
    setError("");
    try {
      await saveOrder({ expected_track_ids: original, track_ids: order });
      if (mounted.current) onSaved();
    } catch (err) {
      if (!mounted.current) return;
      if (err.status === 409) setConflict(true);
      else setError(err.message);
    } finally {
      if (mounted.current) setPending("");
    }
  }

  return (
    <Dialog title="Arrange tracks" onClose={() => { if (!pending) onClose(); }}>
      <div className="project-order-editor">
        <p className="order-project">{project.name} · {order.length} {order.length === 1 ? "track" : "tracks"}</p>
        <ol ref={orderList} className="order-tracks" role="list" aria-label="Listening order">
          {order.map((id, index) => {
            const track = tracksById.get(id);
            const title = track?.title || "Track details unavailable";
            const latest = track?.versions.find(mix => mix.id === track.current_version_id);
            return (
              <li key={id} className="order-track">
                <span className="order-position" id={"order-position-" + id}>
                  <span className="review-sr-only">Position </span>{String(index + 1).padStart(2, "0")}
                  <span className="review-sr-only"> of {order.length}</span>
                </span>
                <div className="order-track-name">
                  <strong>{title}</strong>
                  {latest && <small id={"order-mix-" + id}>{latest.label} · {formatCueTime(latest.duration)}</small>}
                </div>
                {[-1, 1].map(offset => {
                  const direction = offset < 0 ? "earlier" : "later";
                  const boundary = index + offset < 0 || index + offset >= order.length;
                  return (
                    <button key={direction} type="button" className="order-move"
                      aria-label={`Move ${title} ${direction}`} title={`Move ${direction}`}
                      aria-describedby={"order-position-" + id + (latest ? " order-mix-" + id : "")}
                      aria-disabled={boundary || locked} onClick={e => move(index, offset, e.currentTarget)}>
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none"
                        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d={offset < 0 ? "M8 13V3m-4 4 4-4 4 4" : "M8 3v10m-4-4 4 4 4-4"} />
                      </svg>
                    </button>
                  );
                })}
              </li>
            );
          })}
        </ol>
        {(stale || missing) && <div className="order-conflict">
          <p role="alert">{stale ? "This project changed. Reload its current order before making another move." :
            "Some track details are unavailable. Reload the project to arrange all its tracks."}</p>
          <button type="button" className="button secondary" onClick={reload} disabled={!!pending}>
            {pending === "reload" ? "Reloading…" : "Reload order"}
          </button>
        </div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="review-sr-only" role="status">{announcement}</p>
        <div className="order-actions">
          <button ref={cancelButton} type="button" className="button quiet" disabled={!!pending} onClick={onClose}>Cancel</button>
          <button type="button" className="button primary" disabled={locked || sameOrder(order, original)} onClick={save}>
            {pending === "save" ? "Saving…" : "Save order"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
