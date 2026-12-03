"use client";

import { useRef, useState } from "react";
import { linkPlayhead } from "../../lib/track-link.mjs";
import { preciseTime } from "../../lib/hook-range";
import { feedbackMixLabel } from "../../lib/review-queue.mjs";
import ListeningLinkActions from "./listening-link-actions";
import "./track-share.css";

export default function TrackShareDialog({
  Dialog, track, version, hosted, readPlayhead, saveAccess, savePermissions, onClose,
}) {
  const enabled = Boolean(track.share_token);
  const [selection, setSelection] = useState(null);
  const [destination, setDestination] = useState("latest");
  const [moment, setMoment] = useState(null);
  const [pending, setPending] = useState(null);
  const [failedPermissions, setFailedPermissions] = useState(null);
  const busy = Boolean(pending);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const saving = useRef(false);
  const accessControl = useRef(null);
  const requested = selection && selection.token === track.share_token ? selection.enabled : enabled;
  const exact = destination === "mix";
  const mixLabel = feedbackMixLabel(track.versions, version);

  async function update(change) {
    if (saving.current) return;
    saving.current = true;
    setPending(change);
    setError("");
    setNotice("");
    const origin = document.activeElement;
    try {
      if (change.permissions) {
        await savePermissions(change.permissions);
        setFailedPermissions(null);
        setNotice("Listener permissions saved.");
      } else {
        await saveAccess(change.enabled);
        setFailedPermissions(null);
        setSelection(null);
        setDestination("latest");
        setMoment(null);
        setNotice(change.enabled ? "Listening link created." : "Track link turned off.");
      }
    } catch (err) {
      setFailedPermissions(change.permissions || null);
      setError(err.message || "Couldn’t save this sharing change. Try again.");
    } finally {
      saving.current = false;
      setPending(null);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || document.activeElement === origin) {
          const target = change.permissions && origin?.isConnected && !origin.disabled ? origin : accessControl.current;
          target?.focus();
        }
      });
    }
  }

  return (
    <Dialog title="Share track" onClose={() => { if (!saving.current) onClose(); }}>
      <div className="track-share">
        <div className="track-share-summary">
          <p className="track-share-title">{track.title}</p>
          <strong className="share-access-status" id="share-current-access">
            {enabled ? "Link is active" : "Restricted"}
          </strong>
        </div>
        <label className="share-control">
          Track link access
          <select ref={accessControl} value={requested ? "link" : "restricted"} disabled={busy}
            aria-describedby="share-current-access share-access-hint"
            onChange={event => {
              setSelection({ token: track.share_token, enabled: event.target.value === "link" });
              if (!failedPermissions) setError("");
              setNotice("");
            }}>
            <option value="restricted">Restricted</option>
            <option value="link">Anyone with the link</option>
          </select>
        </label>
        <p className="share-hint" id="share-access-hint">
          {enabled
            ? requested ? (hosted ? "Anyone with the track link can open the listening room." : "This listening room opens on this Mac.")
              : "The link stays active until you choose Turn off track link. This also closes every mix and timestamp link for this track."
            : requested ? "The track stays restricted until you choose Create listening link."
              : "This track has no listening link."}
        </p>

        {requested && (
          <div className="share-permissions">
            <label className="share-control">
              Listener role
              <select value={(pending?.permissions?.allow_comments ?? track.allow_comments) === false ? "listen" : "comment"} disabled={busy || Boolean(failedPermissions)}
                onChange={event => {
                  const allow_comments = event.target.value === "comment";
                  update({ permissions: { allow_comments } });
                }}>
                <option value="listen">Can listen</option>
                <option value="comment">Can comment</option>
              </select>
            </label>
            <label className="share-check">
              <input type="checkbox" checked={pending?.permissions?.downloads ?? track.downloads} disabled={busy || Boolean(failedPermissions)}
                onChange={event => {
                  const downloads = event.target.checked;
                  update({ permissions: { downloads } });
                }} />
              Allow file downloads
            </label>
          </div>
        )}

        {requested !== enabled && (
          <button type="button" className={"button " + (requested ? "primary" : "secondary share-revoke")}
            disabled={busy || (requested && Boolean(failedPermissions))} onClick={() => update({ enabled: requested })}>
            {requested ? "Create listening link" : "Turn off track link"}
          </button>
        )}

        {enabled && requested && (
          <div className="share-destination">
            <label className="share-control">
              Link opens
              <select value={destination} onChange={event => {
                setDestination(event.target.value);
                setMoment(null);
              }}>
                <option value="latest">Latest mix</option>
                <option value="mix">This mix · {mixLabel}</option>
              </select>
            </label>
            {exact ? (
              <label className="share-check">
                <input type="checkbox" checked={moment !== null} onChange={event => {
                  setMoment(event.target.checked ? linkPlayhead(readPlayhead(), version.duration) : null);
                }} />
                {moment === null ? "Include current playhead" : "Start at " + preciseTime(moment)}
              </label>
            ) : (
              <p className="share-hint">The same link opens your latest revision.</p>
            )}
            <ListeningLinkActions key={track.share_token} hosted={hosted} token={track.share_token}
              title={track.title} mix={exact ? version.id : null} at={exact ? moment : null} />
          </div>
        )}
        {error && <p className="form-error" role="alert">{failedPermissions ? "Permissions weren’t changed. " : ""}{error}</p>}
        {failedPermissions && (
          <div className="listening-link-actions">
            <button type="button" className="button secondary" disabled={busy}
              onClick={() => update({ permissions: failedPermissions })}>Retry permission change</button>
            <button type="button" className="button quiet" disabled={busy}
              onClick={() => { setFailedPermissions(null); setError(""); }}>Keep saved permissions</button>
          </div>
        )}
        <span className="review-sr-only" role="status">{notice}</span>
      </div>
    </Dialog>
  );
}
