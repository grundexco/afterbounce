"use client";
import { useState } from "react";
import { Dialog } from "./controls";
import { sessionStamp, storyIndex } from "../../lib/session-story.mjs";

export function recorded(mix) {
  const i = storyIndex(mix.id);
  if (i >= 0) return sessionStamp(i);
  return new Date(mix.created_at).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
export function musicalDetails(track, mix) {
  return [mix?.bpm ? mix.bpm + " BPM" : "", mix?.musical_key, track?.tags]
    .filter(Boolean)
    .join(" · ");
}
export function PrivateNotes({ label, itemId, owner, notes }) {
  const key =
    "afterbounce.notes." + (owner || "guest") + "." + label + "." + itemId;
  const [body, setBody] = useState(() => {
    if (owner) {
      try {
        return localStorage.getItem(key) || "";
      } catch {}
    }
    return notes.current.get(key) || "";
  });
  const [result, setResult] = useState("");
  function edit(value) {
    setBody(value);
    notes.current.set(key, value);
    if (owner) {
      try {
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
        setResult(value ? "Saved on this device." : "Cleared.");
      } catch {
        setResult("Browser storage unavailable. Kept for this visit only.");
      }
    } else setResult(value ? "Saved until you exit the demo." : "Cleared.");
  }
  return (
    <details className="work-notes">
      <summary>
        {label} notes{body && <span aria-label="Has notes"> •</span>}
      </summary>
      <label>
        <span>
          {owner ? "Only on this device" : "Only during this guest visit"} ·
          excluded from links
        </span>
        <textarea
          aria-label={label + " notes"}
          placeholder={
            label === "Project"
              ? "Ideas for the track list…"
              : "Production notes for this song…"
          }
          value={body}
          maxLength={3000}
          onChange={(e) => edit(e.target.value)}
          rows={3}
        />
      </label>
      <small role="status">{result}</small>
    </details>
  );
}
export function EditDetails({ track, version, api, reload, close }) {
  const [saving, setSaving] = useState(false),
    [error, fail] = useState("");
  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    fail("");
    try {
      const info = {
        bpm: f.get("bpm") ? Number(f.get("bpm")) : null,
        musical_key: f.get("key").trim(),
      };
      const tags = f.get("tags").trim();
      if (
        info.bpm !== (version.bpm ?? null) ||
        info.musical_key !== (version.musical_key || "")
      )
        await api("versions/" + version.id, "PATCH", info);
      if (tags !== (track.tags || ""))
        await api("tracks/" + track.id, "PATCH", { tags });
      await reload();
      close();
    } catch (err) {
      fail(err.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog title="Track details" onClose={() => !saving && close()}>
      <form className="project-form details-form" onSubmit={save}>
        <p>
          {track.title} · {version.label}
        </p>
        <label>
          Tempo (BPM)
          <input
            name="bpm"
            type="number"
            min="20"
            max="300"
            step=".1"
            defaultValue={version.bpm ?? ""}
          />
        </label>
        <label>
          Key
          <input
            name="key"
            maxLength="16"
            defaultValue={version.musical_key || ""}
          />
        </label>
        <label>
          Track tags
          <input
            name="tags"
            maxLength="300"
            defaultValue={track.tags || ""}
            placeholder="Piano, house, demo"
          />
        </label>
        <small>
          Tempo and key apply to this version. Tags apply to the track.
        </small>
        {error && <p role="alert">{error}</p>}
        <button className="ink-btn" disabled={saving}>
          {saving ? "Saving…" : "Save details"}
        </button>
      </form>
    </Dialog>
  );
}
