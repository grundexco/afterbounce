"use client";

import { useRef, useState } from "react";
import { feedbackMixLabel } from "../lib/review-queue.mjs";
import "./mix-approval.css";

export default function MixApproval({ track, version, shared, api, refresh, onOpen }) {
  const approved = track.versions.find(mix => mix.id === track.approved_version_id);
  const selected = approved?.id === version.id;
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef(false);

  async function changeApproval() {
    if (shared || pending.current) return;
    pending.current = true;
    setSaving(true);
    setMessage("");
    try {
      await api("tracks/" + track.id + "/approval", "PUT", {
        version_id: selected ? null : version.id,
        expected_version_id: track.approved_version_id ?? null,
      });
      try {
        await refresh();
      } catch {
        setMessage("Approval was saved. Refresh to see the latest choice.");
      }
    } catch (error) {
      if (error.status === 409) {
        try {
          await refresh();
          setMessage("Approval changed elsewhere. Review the latest choice before trying again.");
        } catch {
          setMessage("Approval changed elsewhere. Refresh to see the latest choice.");
        }
      } else {
        setMessage(error.message || "Couldn’t save approval. Try again.");
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="mix-approval" aria-label="Mix approval">
      <div className="approval-readout" id="approved-mix-status" tabIndex={-1} aria-live="polite" aria-atomic="true">
        <span>{approved ? "Approved mix" : "Mix approval"}</span>
        <strong>{approved ? feedbackMixLabel(track.versions, approved) : "No approved mix"}</strong>
      </div>
      <div className="approval-actions">
        {approved && !selected && (
          <button type="button" className="text-action" onClick={() => onOpen(approved.id)}>
            Open approved mix
          </button>
        )}
        {!shared && (
          <button type="button" className="button secondary" onClick={changeApproval} aria-disabled={saving}>
            {saving ? "Saving…" : selected ? "Remove approval" : approved ? "Approve this mix instead" : "Approve this mix"}
          </button>
        )}
      </div>
      {message && <p className="approval-message" role="alert">{message}</p>}
    </section>
  );
}
