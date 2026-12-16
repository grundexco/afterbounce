"use client";

import { useRef, useState } from "react";
import "./project-browser.css";

export function FolderIcon({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M3 7a2 2 0 0 1 2-2h5l2.3 2.5H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    </svg>
  );
}

export function ProjectShelf({ projects, onOpen, onNew, renderSleeve }) {
  return (
    <section className="project-shelf" aria-label="Your projects">
      <header>
        <h2>Projects</h2>
        {onNew && <button className="text-action" onClick={onNew}>
          + New project
        </button>}
      </header>
      {projects.length > 0 && (
        <div className="project-catalog">
          {projects.map((p) => (
            <button
              key={p.id}
              className="project-tile"
              onClick={() => onOpen(p.id)}
            >
              <span className="project-jacket" aria-hidden="true">
                {renderSleeve(p) || <FolderIcon size={25} />}
              </span>
              <span>
                <strong>{p.name}</strong>
                <small>
                  {p.track_ids.length}{" "}
                  {p.track_ids.length === 1 ? "track" : "tracks"}
                </small>
              </span>
              <span className="open-cue" aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function useAudioDrop(onImport) {
  // Native file drags cross child rows and controls before leaving the section.
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  const handlers = {
    onDragEnter(event) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      depth.current++;
      setOver(true);
    },
    onDragOver(event) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    onDragLeave() {
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    },
    onDrop(event) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      depth.current = 0;
      setOver(false);
      const files = Array.from(event.dataTransfer.files);
      if (files.length) onImport(files);
    },
  };
  return { over, handlers };
}

export function ImportSurface({
  guest,
  project,
  onImport,
  onExisting,
  hasTracks,
}) {
  const picker = useRef(null);
  const { over, handlers } = useAudioDrop(onImport);
  return (
    <section
      className={"import-surface" + (over ? " drag-active" : "")}
      {...handlers}
    >
      <div className="blank-sleeve" aria-hidden="true">
        <div className="blank-disc" />
        <div className="sleeve-paper">
          <i />
          <b>afterbounce.</b>
        </div>
      </div>
      <div className="import-copy">
        <h2>{over ? "Release to import" : "Drop your audio here"}</h2>
        <p>
          {guest
            ? "Your mixes stay in this browser. No account needed."
            : project
              ? "Add the first mix to this project."
              : "Start with a bounce. Add revisions as the track takes shape."}
        </p>
        <input
          ref={picker}
          hidden
          type="file"
          multiple
          accept=".wav,.mp3,.m4a,.flac,.ogg,audio/*"
          onChange={(e) => {
            const files = Array.from(e.target.files);
            e.target.value = "";
            if (files.length) onImport(files);
          }}
        />
        <div className="import-choices">
          <button
            className="button primary"
            onClick={() => picker.current?.click()}
          >
            Choose audio files
          </button>
          {hasTracks && (
            <button className="text-action" onClick={onExisting}>
              Move an existing track
            </button>
          )}
        </div>
        <small>WAV, MP3, M4A, FLAC or OGG · 50 MB per file</small>
      </div>
    </section>
  );
}

export function ProjectForm({ initial = "", suggested = "", onSave }) {
  const [name, setName] = useState(initial || suggested),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="project-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          await onSave(name.trim());
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Project name
        <input
          autoFocus
          value={name}
          maxLength={80}
          required
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. December sessions"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={!name.trim() || busy} className="button primary">
        {busy ? "Saving…" : initial ? "Save name" : "Create project"}
      </button>
    </form>
  );
}
