"use client";

import { useLayoutEffect, useRef, useState } from "react";
import ListeningLinkActions from "../share/listening-link-actions";
import "./project-link-dialog.css";

export default function ProjectLinkDialog({ Dialog, project, hosted, saveLink, reloadLink, onClose }) {
  const [link, setLink] = useState(project);
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const actions = useRef(null);
  const focusAfterUpdate = useRef(null);
  const stale = conflict || project.share_revision !== link.share_revision;

  useLayoutEffect(() => {
    if (pending) return;
    const origin = focusAfterUpdate.current;
    focusAfterUpdate.current = null;
    if (origin && document.activeElement !== origin && document.activeElement !== document.body) return;
    // A poll can replace the focused action before the producer submits a change.
    if (!origin && !(stale && document.activeElement === document.body)) return;
    actions.current?.querySelector("input[readonly], button")?.focus();
  }, [pending, link, stale]);

  async function update(reload = false) {
    if (pending) return;
    const origin = document.activeElement;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const saved = reload ? await reloadLink() : await saveLink({
        enabled: !link.share_token,
        expected_revision: link.share_revision,
      });
      focusAfterUpdate.current = origin;
      setLink(saved);
      setConflict(false);
      setMessage(reload ? "Current link status loaded." : saved.share_token ? "Project link enabled." : "Project link turned off.");
    } catch (err) {
      if (err.status === 409) {
        focusAfterUpdate.current = origin;
        setConflict(true);
      } else {
        setError(err.message);
      }
    } finally {
      setPending(false);
    }
  }

  const count = project.track_ids.length;
  return (
    <Dialog title="Share project" onClose={() => { if (!pending) onClose(); }}>
      <div className="project-link-dialog">
        <p className="project-link-name"><strong>{project.name}</strong> · <span>{count} {count === 1 ? "track" : "tracks"}</span></p>
        <p className="modal-description">
          {hosted ? "Anyone with the link can hear" : "This link plays"} the latest mix of every track in your saved listening order{hosted ? "." : " on this Mac."} New tracks you add to the project are included.
        </p>
        <div ref={actions}>
          {stale ? (
            <>
              <p className="project-link-notice" role="status">This project link changed in another session. Reload its status before continuing.</p>
              <button type="button" className="button secondary" disabled={pending} onClick={() => update(true)}>
                {pending ? "Reloading…" : "Reload link status"}
              </button>
            </>
          ) : link.share_token ? (
            <>
              <ListeningLinkActions key={link.share_token} hosted={hosted} token={link.share_token} title={project.name} project />
              <div className="project-link-revoke">
                <button type="button" className="text-button danger" disabled={pending} onClick={() => update()}>
                  {pending ? "Turning off…" : "Turn off project link"}
                </button>
                <p>Turning it off leaves individual track links in place.</p>
              </div>
            </>
          ) : (
            <button type="button" className="button primary" disabled={pending} onClick={() => update()}>
              {pending ? "Creating…" : "Create project link"}
            </button>
          )}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <span className="review-sr-only" role="status">{message}</span>
      </div>
    </Dialog>
  );
}
