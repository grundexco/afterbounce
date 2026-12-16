"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { scanAudioFile, validateImport } from "../../lib/audio-scan";
import { artistSampleUrl } from "../../lib/demo-master.mjs";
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
  destination = "your library",
  onFinished,
  autoImport = false, initialFeedback,
}) {
  const [items, dispatch] = useReducer(reduce, []);
  const [selected, setSelected] = useState(null),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [dragging, setDragging] = useState(false),
    [loadingSample, setLoadingSample] = useState(false);
  const formElement = useRef(null),
    queueFocus = useRef(null),
    savedBatch = useRef(false),
    sampleRequest = useRef(null),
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
      const additions = [];
      setError("");
      for (const file of files) {
        try {
          validateImport(file);
          additions.push(queueItem(file, initialFeedback?{...defaults,addressed_comment_id:initialFeedback}:defaults));
        } catch (err) {
          if (revision) setError(file.name + " — " + err.message);
          else additions.push({
            ...queueItem(file), state: "rejected", stage: "Unsupported file", error: err.message,
          });
        }
      }
      if (!additions.length) return;
      dispatch({ type: "add", items: additions, replace: revision });
      setSelected(additions[0].id);
    },
    [revision, initialFeedback],
  );
  const chooseSample = useCallback(async () => {
    sampleRequest.current?.abort();
    const request = new AbortController();
    sampleRequest.current = request;
    setLoadingSample(true);
    setError("");
    try {
      const response = await fetch(
        artistSampleUrl(revision),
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
              revision ? "Melody to master - Final master.wav" : "Melody to master - Drum arrangement.wav",
              { type: "audio/wav" },
            ),
          ],
          {
            title: "Melody to master",
            label: revision ? "Final master" : "Drum arrangement",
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
  const savedCount = items.filter(item => item.state === "saved").length;
  const blocked = items.filter(item => item.state === "scanFailed" || item.state === "rejected");
  const candidates = items.filter(item => item.state === "ready" || item.state === "saveFailed");
  const saveFailures = candidates.filter(item => item.state === "saveFailed").length;
  const batch = !revision && (items.length > 1 || savedBatch.current);
  const disabled = saving || busy;

  // Move keyboard focus along with the selection when a row disappears or needs repair.
  useEffect(() => {
    if (!queueFocus.current || disabled) return;
    const target = queueFocus.current;
    queueFocus.current = null;
    const buttons = formElement.current;
    const control = target === "file"
      ? buttons?.querySelector('input[type="file"]')
      : buttons?.querySelector('[data-import-id="' + target + '"]');
    control?.focus();
  }, [items, disabled]);

  function remove(item) {
    const index = items.indexOf(item);
    const neighbour = items[index + 1] || items[index - 1];
    queueFocus.current = neighbour?.id || "file";
    setSelected(neighbour?.id || null);
    dispatch({ type: "remove", id: item.id });
  }

  function uploadData(item) {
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
    return form;
  }

  async function save(event) {
    event.preventDefault();
    if (submitting.current || busy || next || loadingSample || !candidates.length) return;
    submitting.current = true;
    savedBatch.current = batch;
    setSaving(true);
    setError("");
    let confirmed = savedCount;
    const failedIds = new Set(blocked.map(item => item.id));
    try {
      for (const item of candidates) {
        try {
          const form = uploadData(item);
          dispatch({ id: item.id, patch: { state: "saving", stage: "Saving…", error: "" } });
          const progress=fraction=>dispatch({id:item.id,patch:{progress:fraction,stage:fraction===1?"Confirming…":"Uploading · "+Math.round(fraction*100)+"%"}});
          const result = await onSave(form, confirmed, { batch,progress });
          if (result === false) {
            dispatch({ id: item.id, patch: { state: "ready", stage: "Ready" } });
            return;
          }
          confirmed++;
          dispatch({ id: item.id, patch: { state: "saved", stage: "Saved" } });
        } catch (err) {
          failedIds.add(item.id);
          dispatch({
            id: item.id,
            patch: {
              state: "saveFailed", stage: "Save failed", error: err.message,
              feedbackLocked: err.feedbackLocked ?? item.feedbackLocked,
            },
          });
        }
      }
      if (!failedIds.size) onFinished?.(confirmed, { batch });
      else {
        const first = items.find(item => failedIds.has(item.id));
        setSelected(first.id);
        if (batch) queueFocus.current = first.id;
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  // Direct project imports use the same validation and retry flow as full edits.
  const attempted=useRef(new Set());
  useEffect(()=>{
    if(!autoImport||revision||busy||next||saving||!candidates.length||blocked.length||saveFailures)return;
    if(candidates.some(item=>attempted.current.has(item.id))) return;
    candidates.forEach(item=>attempted.current.add(item.id));
    formElement.current?.requestSubmit();
  },[autoImport,revision,busy,next,saving,candidates,blocked,saveFailures]);
  const needsAttention = blocked.length + saveFailures;
  const receipt = savedCount
    ? savedCount + (savedCount === 1 ? " track added to " : " tracks added to ") + destination + "."
    : "";
  const summary = [
    receipt,
    needsAttention ? needsAttention + (needsAttention === 1 ? " file needs attention." : " files need attention.") : "",
  ].filter(Boolean).join(" ");
  let action = revision ? "Save new mix" : "Add to library";
  if (batch && saveFailures) action = "Save " + candidates.length + (candidates.length === 1 ? " unsaved track" : " unsaved tracks");
  else if (batch && blocked.length) action = "Add " + candidates.length + (candidates.length === 1 ? " ready track" : " ready tracks");
  else if (candidates.length > 1) action = "Add " + candidates.length + " tracks to library";

  return (
    <form ref={formElement} className="audio-import" noValidate={batch} onSubmit={save}>
      {autoImport && (
        <p className="import-context" role="status">
          {items.length
            ? "Adding " + items.length + (items.length === 1 ? " file" : " files") + " to " + destination + "."
            : "Add tracks to " + destination + ". We’ll ask before grouping a matching version."}
        </p>
      )}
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
      {batch && <p className="import-summary" role="status">{summary}</p>}
      {!!items.length && (
        <ul className="import-queue" aria-label="Selected audio">
          {items.map((item) => (
            <li
              key={item.id}
              data-state={item.state}
              className={active?.id === item.id ? "is-selected" : ""}
            >
              <button
                type="button"
                className="import-select"
                data-import-id={item.id}
                aria-pressed={active?.id === item.id}
                onClick={() => setSelected(item.id)}
              >
                <span className="import-track-name">{item.file.name}</span>
                <span className="import-status" role="status">
                  {item.duration ? minuteTime(item.duration) + " · " : ""}
                  {item.stage}
                </span>
                <Waveform peaks={item.peaks} />
                {(item.state === "scanning" || item.state === "queued"|| item.state === "saving") && (
                  <progress
                    max="1"
                    value={item.progress}
                    aria-label={(item.state==="saving"?"Uploading ":"Analyzing ") + item.file.name}
                  />
                )}
              </button>
              {item.state !== "saved" && (
                <button
                  className="import-remove"
                  type="button"
                  disabled={disabled}
                  aria-label={"Remove " + item.file.name}
                  onClick={() => remove(item)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {active && (!autoImport || needsAttention || error) && (
        <div className="import-details" key={active.id}>
          {items.length > 1 && <h3>Details for {active.file.name}</h3>}
          {active.error && (
            <div className="import-error" role="alert">
              {active.error}
              {active.state === "scanFailed" && (
                <button
                  type="button"
                  className="text-button"
                  disabled={disabled}
                  onClick={() => {
                    queueFocus.current = active.id;
                    dispatch({
                      id: active.id,
                      patch: {
                        state: "queued",
                        progress: 0,
                        stage: "Queued",
                        error: "",
                      },
                    });
                  }}
                >
                  Retry scan
                </button>
              )}
            </div>
          )}
          {active.state !== "rejected" && active.state !== "scanFailed" && (
            <>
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
            </>
          )}
        </div>
      )}
      {error && (
        <p className="import-error" role="alert">
          {error}
        </p>
      )}
      {(saving || next || candidates.length > 0) && (
        <button
          className="button primary full"
          disabled={disabled || Boolean(next) || loadingSample}
        >
          {saving || busy
            ? "Saving audio…"
            : next
              ? "Analyzing audio…"
              : action}
        </button>
      )}
      {batch && savedCount > 0 && (
        <button type="button" className="button secondary full" disabled={disabled || !!next}
          onClick={() => onFinished?.(savedCount, { batch })}>Done</button>
      )}
    </form>
  );
}
