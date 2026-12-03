"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { scanAudioFile, validateImport } from "../../lib/audio-scan";
import { fileTitle, withMood } from "../../lib/audio-metadata.mjs";
import MixChangeField from "../mix-change-field";
import FeedbackPicker from "./feedback-picker";
import "./upload.css";

function reduce(items, action) {
  if (action.type === "add")
    return action.replace ? action.items : [...items, ...action.items];
  if (action.type === "remove")
    return items.filter((item) => item.id !== action.id);
  return items.map((item) => {
    if (item.id !== action.id) return item;
    if (action.type === "edit")
      return {
        ...item,
        values: { ...item.values, [action.name]: action.value },
        edited: { ...item.edited, [action.name]: true },
      };
    if (action.type === "scanned") {
      const values = { ...item.values };
      for (const key of ["title", "bpm", "musical_key", "mood"]) {
        if (!item.edited[key])
          values[key] = item.defaults[key] ?? action.scan[key] ?? "";
      }
      return {
        ...item,
        values,
        duration: action.scan.duration,
        peaks: action.scan.peaks,
        state: "ready",
        stage: "Ready",
        progress: 1,
      };
    }
    return { ...item, ...action.patch };
  });
}

function queueItem(file, defaults = {}) {
  return {
    id: crypto.randomUUID(),
    file,
    defaults,
    edited: {},
    state: "queued",
    stage: "Queued",
    progress: 0,
    values: {
      title: fileTitle(file.name),
      label: "",
      change_note: "",
      addressed_comment_id: "",
      bpm: "",
      musical_key: "",
      mood: "",
      tags: "",
      ...defaults,
    },
  };
}

function minuteTime(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

function Waveform({ peaks }) {
  if (!peaks) return null;
  // The miniature waveform comes from this file's actual samples.
  return (
    <svg className="import-wave" viewBox="0 0 79 22" aria-hidden="true">
      {Array.from({ length: 40 }, (_, n) => {
        const h = Math.max(1, 9.5 * Math.max(...peaks.slice(n * 4, n * 4 + 4)));
        return <path key={n} d={`M${2 * n + 0.5} ${11 - h}v${2 * h}`} />;
      })}
    </svg>
  );
}

export default function UploadForm({
  track = null,
  feedbackVersions = [],
  guest = false,
  onSave,
  busy = false,
  startWithDemo = false,
  initialFiles,
  projectId,
  onFinished,
}) {
  const [items, dispatch] = useReducer(reduce, []);
  const [selected, setSelected] = useState(null),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [dragging, setDragging] = useState(false),
    [loadingSample, setLoadingSample] = useState(false);
  const sampleRequest = useRef(null),
    initialBatch = useRef(false),
    submitting = useRef(false),
    depth = useRef(0);
  const active = items.find((item) => item.id === selected) || items[0];
  const revision = Boolean(track);
  const enqueue = useCallback(
    (files, defaults) => {
      if (revision && files.length > 1) {
        setError("Choose one audio file for this revision.");
        return;
      }
      const accepted = [],
        rejected = [];
      for (const file of files) {
        try {
          validateImport(file);
          accepted.push(queueItem(file, defaults));
        } catch (err) {
          rejected.push(file.name + " — " + err.message);
        }
      }
      setError(rejected.join(" "));
      if (!accepted.length) return;
      dispatch({ type: "add", items: accepted, replace: revision });
      setSelected(accepted[0].id);
    },
    [revision],
  );
  const chooseSample = useCallback(async () => {
    sampleRequest.current?.abort();
    const request = new AbortController();
    sampleRequest.current = request;
    setLoadingSample(true);
    setError("");
    try {
      const response = await fetch(
        revision ? "/demo/audio/revision" : "/demo/audio/original",
        { signal: request.signal },
      );
      if (!response.ok)
        throw new Error(
          "The sample could not load. Try again or choose a file.",
        );
      const blob = await response.blob();
      if (!request.signal.aborted)
        enqueue(
          [
            new File(
              [blob],
              revision ? "Relay-revision.wav" : "Relay-demo.wav",
              { type: "audio/wav" },
            ),
          ],
          {
            title: "Relay",
            label: revision ? "Bass lift" : "First mix",
            bpm: "108",
            musical_key: "F minor",
          },
        );
    } catch (err) {
      if (!request.signal.aborted) setError(err.message);
    } finally {
      if (!request.signal.aborted) setLoadingSample(false);
    }
  }, [enqueue, revision]);
  useEffect(() => {
    if (initialFiles?.length && !initialBatch.current) {
      initialBatch.current = true;
      enqueue(initialFiles);
    }
  }, [enqueue, initialFiles]);
  useEffect(() => {
    if (startWithDemo) chooseSample();
    return () => sampleRequest.current?.abort();
  }, [chooseSample, startWithDemo]);

  // Scan one file at a time, including when more files are dropped into a running queue.
  const next = items.find(
    (item) => item.state === "queued" || item.state === "scanning",
  );
  const nextFile = next?.file,
    nextId = next?.id;
  useEffect(() => {
    if (!nextFile) return;
    const request = new AbortController();
    const update = (patch) => {
      if (!request.signal.aborted) dispatch({ id: nextId, patch });
    };
    scanAudioFile(nextFile, {
      signal: request.signal,
      onProgress: ({ stage, progress }) =>
        update({ state: "scanning", stage, progress }),
    })
      .then((scan) => {
        if (!request.signal.aborted)
          dispatch({ type: "scanned", id: nextId, scan });
      })
      .catch((err) =>
        update({
          state: "scanFailed",
          stage: "Scan failed",
          error: err.message,
        }),
      );
    return () => request.abort();
  }, [nextFile, nextId]);

  function addFiles(files) {
    sampleRequest.current?.abort();
    setLoadingSample(false);
    enqueue(files);
  }
  function field(name, label, options = {}) {
    if (!active) return null;
    return (
      <label className="field">
        {label}
        <input
          name={name}
          autoComplete="off"
          {...options}
          value={active.values[name]}
          disabled={saving || busy || active.state === "saved"}
          onChange={(event) =>
            dispatch({
              type: "edit",
              id: active.id,
              name,
              value: event.target.value,
            })
          }
        />
      </label>
    );
  }
  async function save(event) {
    event.preventDefault();
    if (submitting.current || busy || next || loadingSample) return;
    submitting.current = true;
    setSaving(true);
    setError("");
    let current;
    try {
      for (const item of items) {
        if (item.state === "saved") continue;
        current = item;
        if (item.state !== "ready" && item.state !== "saveFailed")
          throw new Error("Retry the audio scan or remove this file first.");
        const values = item.values;
        if (!revision && !values.title.trim())
          throw new Error("Give this track a title.");
        if (
          values.bpm !== "" &&
          (!Number.isFinite(Number(values.bpm)) ||
            +values.bpm < 20 ||
            +values.bpm > 300)
        )
          throw new Error("Use a tempo between 20 and 300 BPM.");
        const tags = withMood(values.tags, values.mood);
        if (!revision && tags.length > 300)
          throw new Error(
            "Shorten the tags and mood to 300 characters combined.",
          );
        const form = new FormData();
        form.set("file", item.file);
        for (const key of ["title", "label", "bpm", "musical_key"])
          form.set(key, values[key]);
        if (track) {
          form.set("trackId", track.id);
          form.set("change_note", values.change_note);
          if (values.addressed_comment_id)
            form.set("addressed_comment_id", values.addressed_comment_id);
        } else {
          form.set("tags", tags);
          if (projectId) form.set("projectId", projectId);
        }
        dispatch({
          id: item.id,
          patch: { state: "saving", stage: "Saving…", error: "" },
        });
        const result = await onSave(form, items.indexOf(item));
        if (result === false) {
          dispatch({ id: item.id, patch: { state: "ready", stage: "Ready" } });
          return;
        }
        dispatch({ id: item.id, patch: { state: "saved", stage: "Saved" } });
      }
      onFinished?.(items.length);
    } catch (err) {
      if (current) {
        setSelected(current.id);
        dispatch({
          id: current.id,
          patch: {
            state: "saveFailed",
            stage: "Save failed",
            error: err.message,
            feedbackLocked: err.feedbackLocked ?? current.feedbackLocked,
          },
        });
      } else setError(err.message);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }
  const remaining = items.filter((item) => item.state !== "saved").length;
  const disabled = saving || busy,
    scanFailed = items.some((item) => item.state === "scanFailed");
  const action =
    remaining > 1
      ? `Add ${remaining} tracks to library`
      : revision
        ? "Save new mix"
        : "Add to library";

  return (
    <form className="audio-import" onSubmit={save}>
      {revision && (
        <p className="import-context">
          New revision of <strong>{track.title}</strong>
        </p>
      )}
      <label
        className={
          "import-drop" +
          (dragging ? " is-over" : "") +
          (items.length ? " is-compact" : "")
        }
        onDragEnter={(e) => {
          e.preventDefault();
          if (!disabled) {
            depth.current++;
            setDragging(true);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          depth.current = Math.max(0, depth.current - 1);
          if (!depth.current) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          depth.current = 0;
          setDragging(false);
          if (!disabled) addFiles([...e.dataTransfer.files]);
        }}
      >
        <svg
          className="import-source-icon"
          width="36"
          height="30"
          viewBox="0 0 36 30"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M2 12v6m5-10v14m5-20v26m5-21v16m5-14v11m5-17v11m5-6v5" />
        </svg>
        <strong>
          {dragging
            ? "Release to scan"
            : revision
              ? "Drop your revised mix"
              : items.length
                ? "Add more audio"
                : "Drop your audio here"}
        </strong>
        <span>
          {!items.length && "or choose from your device · "}WAV, MP3, M4A, FLAC,
          OGG
        </span>
        {!items.length && <small>Up to 50 MB and 10 minutes per file</small>}
        <input
          disabled={disabled}
          type="file"
          name="file"
          aria-label="Audio file"
          multiple={!revision}
          accept=".wav,.mp3,.m4a,.flac,.ogg"
          onChange={(e) => {
            const files = Array.from(e.target.files);
            e.target.value = "";
            if (files.length) addFiles(files);
          }}
        />
      </label>
      {!items.length && (
        <button
          className="import-sample"
          type="button"
          disabled={disabled || loadingSample}
          onClick={chooseSample}
        >
          {loadingSample
            ? "Loading sample…"
            : revision
              ? "Use sample revision"
              : "Use sample audio"}
        </button>
      )}
      {!!items.length && (
        <ul className="import-queue" aria-label="Selected audio">
          {items.map((item) => (
            <li
              key={item.id}
              className={active?.id === item.id ? "is-selected" : ""}
            >
              <button
                type="button"
                className="import-select"
                aria-pressed={active?.id === item.id}
                onClick={() => setSelected(item.id)}
              >
                <span className="import-track-name">{item.file.name}</span>
                <span className="import-status" role="status">
                  {item.duration ? minuteTime(item.duration) + " · " : ""}
                  {item.stage}
                </span>
                <Waveform peaks={item.peaks} />
                {(item.state === "scanning" || item.state === "queued") && (
                  <progress
                    max="1"
                    value={item.progress}
                    aria-label={"Analyzing " + item.file.name}
                  />
                )}
              </button>
              {item.state !== "saved" && (
                <button
                  className="import-remove"
                  type="button"
                  disabled={disabled}
                  aria-label={"Remove " + item.file.name}
                  onClick={() => dispatch({ type: "remove", id: item.id })}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {active && (
        <div className="import-details" key={active.id}>
          {items.length > 1 && <h3>Details for {active.file.name}</h3>}
          {active.error && (
            <div className="import-error" role="alert">
              {active.error}
              {active.state === "scanFailed" && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    dispatch({
                      id: active.id,
                      patch: {
                        state: "queued",
                        progress: 0,
                        stage: "Queued",
                        error: "",
                      },
                    })
                  }
                >
                  Retry scan
                </button>
              )}
            </div>
          )}
          {!revision &&
            field("title", "Track title", { required: true, maxLength: 200 })}
          <div className="import-music">
            {field("bpm", "BPM", {
              type: "number",
              min: 20,
              max: 300,
              step: ".1",
              placeholder: "Unknown",
            })}
            {field("musical_key", "Key", {
              maxLength: 16,
              placeholder: "Unknown",
            })}
            {!revision &&
              field("mood", "Mood", { maxLength: 40, placeholder: "Unknown" })}
          </div>
          {revision &&
            field("label", "Mix name", {
              maxLength: 100,
              placeholder: "Mix " + (track.versions.length + 1),
            })}
          {revision && (
            <MixChangeField
              guest={guest}
              value={active.values.change_note}
              disabled={disabled || active.state === "saved"}
              onChange={(event) =>
                dispatch({
                  type: "edit",
                  id: active.id,
                  name: "change_note",
                  value: event.target.value,
                })
              }
            />
          )}
          {revision && (
            <FeedbackPicker
              versions={feedbackVersions}
              value={active.values.addressed_comment_id}
              disabled={disabled || active.state === "saved"}
              locked={active.feedbackLocked}
              onChange={(value) => dispatch({
                type: "edit", id: active.id, name: "addressed_comment_id", value,
              })}
            />
          )}
          {!revision && (
            <details className="import-additional">
              <summary>Mix name and tags</summary>
              {field("label", "Mix name", {
                maxLength: 100,
                placeholder: "Mix 1",
              })}
              {field("tags", "Tags", {
                maxLength: 300,
                placeholder: "late night, instrumental",
              })}
            </details>
          )}
          <p className="import-hint">
            Edit any suggestion. Uncertain estimates stay blank.
          </p>
        </div>
      )}
      {error && (
        <p className="import-error" role="alert">
          {error}
        </p>
      )}
      {!!items.length && (
        <button
          className="button primary full"
          disabled={disabled || Boolean(next) || scanFailed || !remaining}
        >
          {saving || busy
            ? "Saving audio…"
            : next
              ? "Analyzing audio…"
              : action}
        </button>
      )}
    </form>
  );
}
