"use client";

import { useEffect, useId, useRef, useState } from "react";
import "./local-profile.css";

const nameKey = "afterbounce.localProducerName";
const defaultName = "Michael Grund";

function normalizedName(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed && trimmed.length <= 60 ? trimmed : "";
}

export function useLocalProducerName(enabled) {
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (!enabled) return;
    function readName() {
      try {
        setName(normalizedName(localStorage.getItem(nameKey)) || defaultName);
      } catch {
        // A browser with storage disabled can still open the workspace.
        setName(defaultName);
      }
    }
    function sync(event) {
      if (event.key === nameKey || event.key === null) readName();
    }
    readName();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [enabled]);

  function saveName(value) {
    const next = normalizedName(value);
    if (!enabled)
      throw new Error("Open your local workspace to edit this profile.");
    if (!next) throw new Error("Enter a name between 1 and 60 characters.");
    try {
      localStorage.setItem(nameKey, next);
    } catch {
      throw new Error(
        "Allow browser storage for Afterbounce, then try saving again.",
      );
    }
    setName(next);
    return next;
  }
  return { name, saveName };
}

export default function LocalProfile({ name, onSave, onClose }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const title = useId();
  const help = useId();
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    input.current.focus();
    return () => {
      element.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  function save(event) {
    event.preventDefault();
    try {
      onSave(draft);
    } catch (err) {
      setError(err.message || "Could not save this profile. Please try again.");
      input.current.focus();
      return;
    }
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      className="local-profile-dialog"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== dialog.current) return;
        const bounds = dialog.current.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={title}>Local profile</h2>
      </div>
      <form onSubmit={save}>
        <label className="field">
          Producer name
          <input
            ref={input}
            autoComplete="nickname"
            maxLength={60}
            required
            value={draft}
            aria-describedby={help}
            onChange={(event) => {
              setDraft(event.target.value);
              setError("");
            }}
          />
        </label>
        <p id={help} className="modal-description">
          This name is saved in this browser.
        </p>
        {error && (
          <p role="alert" className="local-profile-error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" type="submit">
            Save name
          </button>
        </div>
      </form>
    </dialog>
  );
}
