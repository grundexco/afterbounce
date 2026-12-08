"use client";
import { useEffect, useRef, useState } from "react";
import { audioFrames } from "../../lib/audio-response.mjs";
import { newHookIntensity } from "../../lib/appearance.mjs";
import { drawVisualizer } from "../../lib/visualizer-renderer";
import { guestApi, useGuestAudio, watchGuestLibrary } from "../../lib/guest-api";
import { demoMasterId } from "../../lib/demo-master.mjs";
import { openDemoMaster } from "../../lib/guest-library.mjs";
import ExportPanel from "./export-panel";
import HookComparison from "./hook-comparison";
import { visualizerStyles } from "../../lib/visualizer-styles.mjs";
import { mixMusic } from "../../lib/visualizer-music.mjs";
import { displayFaces, titleFaces, compositions, readyTitleFont } from "../../lib/visualizer-titles.mjs";
import LookAudition from "./look-audition";
import {auditionLooks, auditionPassage, auditionSettings} from "../../lib/look-audition.mjs";
import StyleSample from "./style-sample";
import useHookAuditionLayout from "./use-hook-audition-layout";
import { feedbackMixLabel } from "../../lib/review-queue.mjs";
import { frameSizes } from "../../lib/export-hook";
import {
  barPresets,
  hookFromNote,
  hookOnRevision,
  presetHook,
  resizeHook,
  preciseTime,
  roundTime,
} from "../../lib/hook-range";
import "./visualizer.css";

const COLORS = [
  ["fluoro", "Fluorescent", "#ff4879"],
  ["sage", "Sage", "#b2d8c6"],
  ["ember", "Ember", "#eeb78f"],
  ["ice", "Ice", "#a9c9ec"],
  ["mono", "Mono", "#e2e1d8"],
];

const recipeDraft = (r) => ({
  name: r.name,
  start: r.start,
  end: r.end,
  settings: r.settings,
});
async function networkRequest(path, method = "GET", body) {
  const response = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function HookTimeline({ version, range, time, onRange, onSeek, disabled }) {
  const ref = useRef(null),
    drag = useRef(null);
  const duration = version.duration;
  function begin(e, edge) {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      edge,
      x: e.clientX,
      range: { start: range.start, end: range.end },
      width: ref.current.getBoundingClientRect().width,
    };
  }
  function move(e) {
    if (disabled || !drag.current) return;
    const d = drag.current,
      delta = ((e.clientX - d.x) / d.width) * duration;
    onRange(
      resizeHook(
        d.range,
        d.edge,
        (d.edge === "end" ? d.range.end : d.range.start) + delta,
        duration,
      ),
    );
  }
  function keys(e, edge) {
    if (disabled) return;
    const step = e.shiftKey ? 1 : 0.1;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const current = edge === "end" ? range.end : range.start;
    const value =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? duration
          : current + (e.key === "ArrowRight" ? step : -step);
    onRange(resizeHook(range, edge, value, duration));
  }
  const slider = (edge, label) => ({
    role: "slider",
    "aria-label": label,
    "aria-valuemin": edge === "end" ? range.start + Math.min(0.5, duration) : 0,
    "aria-valuemax":
      edge === "start"
        ? range.end - Math.min(0.5, duration)
        : edge === "move"
          ? duration - (range.end - range.start)
          : duration,
    "aria-valuenow": edge === "end" ? range.end : range.start,
    "aria-valuetext": preciseTime(edge === "end" ? range.end : range.start),
    "aria-disabled": disabled,
    tabIndex: disabled ? -1 : 0,
    onPointerDown: (e) => begin(e, edge),
    onPointerMove: move,
    onPointerUp: () => {
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onKeyDown: (e) => keys(e, edge),
  });
  return (
    <div className="hook-timeline">
      <div
        className="hook-wave"
        ref={ref}
        onClick={(e) => {
          if (!disabled && e.target.closest(".hook-drag") === null)
            onSeek(
              ((e.clientX - ref.current.getBoundingClientRect().left) /
                ref.current.getBoundingClientRect().width) *
                duration,
            );
        }}
      >
        <svg
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {version.peaks.map((p, i) => (
            <rect
              key={i}
              x={(i * 1000) / version.peaks.length}
              y={50 - Math.max(2, p * 42)}
              width={(1000 / version.peaks.length) * 0.55}
              height={Math.max(4, p * 84)}
              rx="1"
              fill="#647469"
            />
          ))}
        </svg>
        <div
          className="hook-shade"
          style={{ left: 0, width: (range.start / duration) * 100 + "%" }}
        />
        <div
          className="hook-shade"
          style={{ left: (range.end / duration) * 100 + "%", right: 0 }}
        />
        <div
          className="hook-selection"
          style={{
            left: (range.start / duration) * 100 + "%",
            width: ((range.end - range.start) / duration) * 100 + "%",
          }}
        >
          <div
            className="hook-drag hook-body"
            {...slider("move", "Move hook selection")}
            title="Drag to move the hook. Arrow keys adjust by 0.1 seconds; Shift by 1 second."
          />
          <div
            className="hook-drag hook-handle left"
            {...slider("start", "Hook start")}
            title="Drag to trim the start"
          >
            <span />
          </div>
          <div
            className="hook-drag hook-handle right"
            {...slider("end", "Hook end")}
            title="Drag to trim the end"
          >
            <span />
          </div>
        </div>
        <div
          className="hook-playhead"
          style={{ left: Math.min(100, (time / duration) * 100) + "%" }}
          aria-hidden="true"
        />
      </div>
      <div className="hook-ruler" aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <span key={n}>{preciseTime(duration * n)}</span>
        ))}
      </div>
    </div>
  );
}

function TimeField({ inputRef, label, value, min, max, disabled, invalid, onCommit, onEditing }) {
  const [text, setText] = useState(String(roundTime(value)));
  const edited = useRef(false);
  useEffect(() => {
    setText(String(roundTime(value)));
    edited.current = false;
  }, [value]);
  function commit() {
    if (!edited.current || disabled) return;
    const number = Number(text);
    if (text.trim() && number === roundTime(value)) {
      // Re-entering the displayed time keeps the mix's precise sample endpoint.
      setText(String(roundTime(value)));
      edited.current = false;
      onEditing(false);
      return;
    }
    if (
      !text.trim() ||
      !Number.isFinite(number) ||
      number < min ||
      number > max
    ) {
      const lower = Math.min(roundTime(value), Math.ceil(min * 1000) / 1000);
      const upper = Math.max(roundTime(value), Math.floor(max * 1000) / 1000);
      onEditing(`${label} must be between ${lower} and ${upper} seconds.`);
      return;
    }
    edited.current = false;
    onEditing(false);
    onCommit(number);
  }
  return (
    <label className="time-field">
      {label}
      <input
        ref={inputRef}
        aria-label={"Hook " + label.toLowerCase() + " seconds"}
        aria-invalid={invalid}
        aria-describedby={invalid ? "time-error-" + label : undefined}
        type="text"
        inputMode="decimal"
        value={text}
        disabled={disabled}
        onChange={(e) => {
          edited.current = true;
          setText(e.target.value);
          onEditing(true);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            setText(String(roundTime(value)));
            edited.current = false;
            onEditing(false);
            e.currentTarget.blur();
          }
        }}
      />
      <span>sec</span>
    </label>
  );
}

export default function VisualizerEditor({ versionId, hosted = false, guest = false }) {
  const request = guest ? guestApi : networkRequest;
  const libraryPath = guest ? "/try" : "/";
  const [contextQuery, setContextQuery] = useState("");
  const [track, setTrack] = useState(null),
    [draft, setDraft] = useState(null),
    [saved, setSaved] = useState(null),
    [baseline, setBaseline] = useState("");
  const [noteOrigin, setNoteOrigin] = useState("");
  const [transfer, setTransfer] = useState(null);
  const [comparingHook, setComparingHook] = useState(false);
  const compareTrigger = useRef(null);
  const destinationHeading = useRef(null);
  const hookStartField = useRef(null);
  const transferLink = useRef(null);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [conflict, setConflict] = useState(false);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [loop, setLoop] = useState(true),
    [auditionMix, setAuditionMix] = useState(false),
    [volume, setVolume] = useState(0.75),
    [animate, setAnimate] = useState(false),
    [rangeEditing, setRangeEditing] = useState({}),
    [rangeEpoch, setRangeEpoch] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [lookSession, setLookSession] = useState(null), [lookChoice, setLookChoice] = useState("current");
  const lookCanvas = useRef(null), lookTrigger = useRef(null);
  const playbackRequest = useRef(null);
  const audio = useRef(null),
    canvas = useRef(null),
    transport = useRef(null),
    context = useRef(null),
    readFrame = useRef(null),
    heldFrame = useRef(null),
    latest = useRef(null),
    leaving = useRef(false),
    lastClock = useRef(0);
  const hookLayout = useHookAuditionLayout(Boolean(transfer) && !loading, hookStartField, transport);
  const version = track?.versions.find((v) => v.id === versionId);
  const originalMix = transfer && track?.versions.find(mix => mix.id === transfer.sourceId);
  const guestSource = useGuestAudio(guest && draft ? version?.id : null);
  const revisedUrl = guest ? guestSource?.url : version && "/api/audio/" + version.id;
  const dirty =
    !!draft &&
    (JSON.stringify(draft) !== baseline ||
      Object.values(rangeEditing).some(Boolean));
  const previewStart = lookSession?.start ?? (auditionMix ? 0 : draft?.start);
  const previewEnd = lookSession?.end ?? (auditionMix ? version?.duration : draft?.end);
  latest.current = { draft, loop: !!lookSession || (!auditionMix && loop), playing, animate };
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    let lastReduced;
    function sync() {
      const reduced = preference.matches || root.dataset.motion === "reduce";
      // A palette change can rewrite data-motion. Keep a deliberate preview
      // override until the effective motion preference actually changes.
      if (reduced !== lastReduced) setAnimate(!reduced);
      lastReduced = reduced;
    }
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    preference.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", sync);
    };
  }, []);
  useEffect(() => {
    let active = true;
    async function load() {
      const params = new URLSearchParams(location.search);
      const recipeId = params.get("recipe");
      const fromRecipe = !recipeId && params.get("fromRecipe");
      const scope = new URLSearchParams();
      for (const name of ["project", "view"]) {
        if (params.get(name)) scope.set(name, params.get(name));
      }
      const noteId = recipeId || fromRecipe ? params.get("returnNote") : params.get("note");
      const tileId = (recipeId || fromRecipe) && params.get("returnRecipe");
      if (noteId) scope.set("returnNote", noteId);
      else if (tileId) scope.set("returnRecipe", tileId);
      setContextQuery(scope.toString());
      try {
        const owner = guest && versionId === demoMasterId ? await openDemoMaster() : await request(
          "versions/" + encodeURIComponent(versionId) + "/track",
        );
        const mix = owner.versions.find((v) => v.id === versionId);
        if (!mix)
          throw new Error(
            "This source mix could not be found. Return to your library to choose another mix.",
          );
        // Return cues from a carried look still belong to their original mix.
        const returnMix = params.get("returnMix");
        if ((noteId || tileId) && owner.versions.some(v => v.id === returnMix)) {
          scope.set("returnMix", returnMix);
        }
        let initial, origin = "", record = null, handoff = null;
        if (recipeId) {
          // A deleted gallery item can still return to its source track.
          if (active && scope.has("returnRecipe")) setTrack(owner);
          record = await request("visualizers/" + recipeId);
          if (record.version_id !== versionId)
            throw new Error(
              "This visualizer belongs to a different mix. Reopen it from the library.",
            );
          initial = recipeDraft(record);
        } else if (fromRecipe) {
          // Read the recipe from this producer's track snapshot. The URL pins
          // both versions even if another revision arrives before they save.
          const source = owner.versions.find(v => v.visualizers?.some(r => r.id === fromRecipe));
          if (active) setTrack(owner);
          if (!source || owner.versions.indexOf(source) <= owner.versions.indexOf(mix)) {
            throw new Error("Open a saved look from an earlier mix of this track to reuse it here.");
          }
          const recipe = source.visualizers.find(r => r.id === fromRecipe);
          const proposed = hookOnRevision(recipe, mix.duration);
          const originalQuery = new URLSearchParams(scope);
          originalQuery.set("recipe", recipe.id);
          handoff = {
            sourceId: source.id,
            sourceLabel: feedbackMixLabel(owner.versions, source),
            name: recipe.name,
            previous: { start: recipe.start, end: recipe.end },
            proposed,
            originalHref: (guest ? "/try" : "") + "/visualizer/" + source.id + "?" + originalQuery + "#reuse-look",
          };
          if ((noteId || tileId) && !scope.has("returnMix")) scope.set("returnMix", source.id);
          initial = { ...recipeDraft(recipe), ...proposed };
          if (recipe.settings.musicInfo) initial.settings={...initial.settings,
            musicInfo:mixMusic(mix,recipe.settings.musicInfo)};
        } else {
          let range;
          if (noteId !== null) {
            const note = mix.comments?.find(comment => comment.id === noteId);
            if (!note || !Number.isFinite(note.time) || note.time < 0 || note.time > mix.duration) {
              if (active) setTrack(owner);
              throw new Error("This note is unavailable on the source mix. Open the mix to choose another note.");
            }
            range = hookFromNote(note.time, mix.duration);
            origin = "Note at " + preciseTime(note.time) + ".";
            if (range.start < note.time) {
              origin += mix.duration < 0.5
                ? " The initial hook uses the whole mix because it is shorter than half a second."
                : " The initial hook uses the final half-second to include this note.";
            }
          } else {
            range = presetHook(Number(params.get("start")) || 0, 15, mix.duration);
          }
          const edition = guest && mix.id===demoMasterId && Object.hasOwn(auditionLooks,params.get("look")) ? auditionLooks[params.get("look")] : null;
          initial = {
            name: owner.title.slice(0, 73) + " — hook",
            ...range,
            settings: {
              style: "dyefront",
              font: "bricolage",
              ...(guest && mix.id===demoMasterId ? { musicInfo:mixMusic({...mix,bpm:mix.bpm||61},{showBpm:true}) } : {}),
              edgeToEdge: true,
              palette: "sage",
              aspect: "9:16",
              intensity: newHookIntensity(),
              response: "dynamic",
              title: owner.title.slice(0, 80),
              subtitle: "",
              showTitle: true,
              ...edition?.settings,
            },
          };
        }
        if (active) {
          setTrack(owner);
          setContextQuery(scope.toString());
          setTransfer(handoff);
          setError("");
          setDraft(initial);
          setSaved(record);
          setNoteOrigin(origin);
          setBaseline(JSON.stringify(initial));
          setTime(initial.start);
          setAuditionMix(false);
          setLookSession(null);
          setLoading(false);
        }
      } catch (e) {
        if (active) {
          setDraft(null);
          setError(e.message);
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [request, versionId, guest]);
  useEffect(() => {
    if (loading) return;
    if (document.activeElement !== document.body) return;
    if (destinationHeading.current) destinationHeading.current.focus();
    else if (location.hash === "#reuse-look") transferLink.current?.focus();
  }, [loading]);
  useEffect(() => {
    if (!track) return;
    let active = true;
    const refresh = async () => {
      try {
        const updated = await request("tracks/" + track.id);
        if (active) setTrack(updated);
      } catch (error) {
        if (active && guest && error.status === 404) {
          pausePreview();
          setError("This mix was removed from the guest library in another tab.");
          setTrack(null);
          setDraft(null);
        }
      }
    };
    const unsubscribe = guest ? watchGuestLibrary(refresh) : undefined;
    const timer = guest ? undefined : setInterval(refresh, 10000);
    return () => {
      active = false;
      unsubscribe?.();
      clearInterval(timer);
    };
  }, [guest, request, track?.id]);
  useEffect(() => {
    const warn = (e) => {
      if (dirty && !leaving.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(
    () => () => {
      playbackRequest.current = null;
      context.current?.close();
    },
    [],
  );
  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume, loading]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && playbackRequest.current) {
        pausePreview();
        setNotice("Preview paused while you were away.");
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, []);
  useEffect(() => {
    if (!canvas.current || !draft || !version) return;
    const settings = lookSession ? auditionSettings(draft.settings, lookChoice) : draft.settings;
    const [w, h] = frameSizes[settings.aspect];
    // The compact monitor shares the media element, analyser and single render loop.
    const stage = canvas.current.parentElement;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const scale = lookSession ? Math.min(1, 576 / Math.max(w, h)) :
      Math.min(1, Math.max(.25, Math.min(stage.clientWidth/w,stage.clientHeight/h)*density));
    const width = Math.round(w * scale), height = Math.round(h * scale);
    let frame, cancelled = false, lastDraw = -Infinity;
    const draw = () => {
      const el = audio.current,
        d = latest.current.draft;
      if (el && !el.paused) {
        if (
          el.currentTime >= previewEnd ||
          el.currentTime < previewStart - 0.05
        ) {
          if (latest.current.loop) {
            el.currentTime = previewStart;
          } else {
            pausePreview();
            el.currentTime = previewEnd;
          }
        }
        if (performance.now() - lastClock.current > 100) {
          setTime(el.currentTime);
          lastClock.current = performance.now();
        }
      }
      if (latest.current.playing) frame = requestAnimationFrame(draw);
      const now = performance.now();
      if (lastDraw !== -Infinity && (!latest.current.animate || now - lastDraw < 1000 / 30 - 1)) return;
      lastDraw = now;
      const live = latest.current.animate && el && !el.paused;
      const c = lookSession ? lookCanvas.current : canvas.current;
      if (!c) return;
      if (c.width !== width || c.height !== height) {
        c.width = width;
        c.height = height;
      }
      const at = el?.currentTime ?? previewStart;
      if (live && readFrame.current) {
        heldFrame.current = { versionId, mode: settings.response, at,
          signal: readFrame.current(at, settings.response === "dynamic") };
      }
      const held = heldFrame.current;
      const useSignal = latest.current.animate && held?.versionId === versionId &&
        held.mode === settings.response && Math.abs(held.at-at) < .14;
      drawVisualizer(c.getContext("2d"), {
        width,
        height,
        elapsed: useSignal ? Math.max(0,at-previewStart) : undefined,
        time: latest.current.animate
          ? (el?.currentTime ?? previewStart)
          : previewStart,
        ...(useSignal ? held.signal : {}),
        settings,
        progress: !latest.current.animate ? 0 : Math.max(
          0,
          Math.min(
            1,
            ((el?.currentTime ?? previewStart) - (lookSession ? d.start : previewStart)) /
              (lookSession ? d.end - d.start : previewEnd - previewStart),
          ),
        ),
      });
    };
    draw();
    if (settings.font) readyTitleFont(settings.font).then(() => {
      if (cancelled) return;
      lastDraw=-Infinity;
      if (!latest.current.playing) draw();
    });
    return () => { cancelled=true; cancelAnimationFrame(frame); };
  }, [
    draft,
    playing,
    playing ? null : time,
    lookSession, lookChoice,
    animate,
    previewStart,
    previewEnd,
    version?.id,
  ]);
  function change(fields) {
    setDraft((d) => ({ ...d, ...fields }));
    setNotice("");
    setError("");
  }
  function appearance(fields) {
    setDraft((d) => ({ ...d, settings: { ...d.settings, ...fields } }));
    setNotice("");
  }
  function openLookAudition() {
    if (focusInvalidHookTime()) return;
    const origin = audio.current?.currentTime ?? time;
    const range = auditionPassage(draft, version.duration, version.peaks, origin);
    pausePreview();
    setLookChoice("current");
    setLookSession({...range, origin});
    seek(range.start);
  }
  function finishLookAudition(keep) {
    pausePreview();
    seek(lookSession.origin);
    if (keep && auditionLooks[lookChoice]) {
      appearance(auditionLooks[lookChoice].settings);
      setNotice("Look applied. Your hook and frame are unchanged.");
    }
    setLookSession(null);
    requestAnimationFrame(() => lookTrigger.current?.focus({preventScroll:true}));
  }
  function seek(position) {
    if (audio.current) audio.current.currentTime = position;
    setTime(position);
  }
  function choosePreview(fullMix) {
    setAuditionMix(fullMix);
    const position = audio.current?.currentTime ?? time;
    if (!fullMix && (position < draft.start || position >= draft.end))
      seek(draft.start);
  }
  function adjustTransferredHook() {
    if (auditionMix) {
      pausePreview();
      choosePreview(false);
    }
    hookLayout.focusStart();
  }
  function focusInvalidHookTime() {
    const input = hookStartField.current?.closest(".hook-controls")?.querySelector('input[aria-invalid="true"]');
    if (input) hookLayout.focusInvalid(input);
    return Boolean(input);
  }
  function openHookComparison(event) {
    if (focusInvalidHookTime()) return;
    compareTrigger.current = event.currentTarget;
    pausePreview();
    setComparingHook(true);
  }
  function closeHookComparison() {
    setComparingHook(false);
    const trigger = compareTrigger.current;
    compareTrigger.current = null;
    if (trigger === hookLayout.compare.current) hookLayout.focusCompare();
    else trigger?.focus({ preventScroll: true });
  }
  function setHookAtPlayhead() {
    const position = audio.current?.currentTime ?? time;
    const range = presetHook(
      position,
      draft.end - draft.start,
      version.duration,
    );
    applyRange(range);
    setAuditionMix(false);
    seek(range.start);
    transport.current?.focus();
    setNotice(
      `Hook set to ${preciseTime(range.start)}–${preciseTime(range.end)}.`,
    );
  }
  function updateRange(range) {
    change(range);
    const el = audio.current;
    if (
      !auditionMix &&
      el &&
      (el.currentTime < range.start || el.currentTime > range.end)
    )
      seek(range.start);
  }
  function applyRange(range) {
    setRangeEditing({});
    setRangeEpoch((epoch) => epoch + 1);
    updateRange(range);
  }
  function pausePreview() {
    playbackRequest.current = null;
    audio.current?.pause();
  }
  async function play() {
    const el = audio.current;
    if (!el) return;
    if (playbackRequest.current || !el.paused) {
      pausePreview();
      return;
    }
    if (!auditionMix && focusInvalidHookTime()) return;
    const request = Symbol();
    playbackRequest.current = request;
    try {
      if (!context.current && window.AudioContext) {
        // Resume before routing native audio. If analysis is unavailable, playback remains usable.
        let ac;
        try {
          ac = new window.AudioContext();
          await ac.resume();
          if (playbackRequest.current !== request || audio.current !== el) { await ac.close(); return; }
          const an = ac.createAnalyser();
          const read = audioFrames(an);
          an.connect(ac.destination);
          ac.createMediaElementSource(el).connect(an);
          context.current = ac;
          readFrame.current = read;
        } catch {
          if (ac && ac.state !== "closed") await ac.close().catch(() => {});
          setNotice("Audio analysis is unavailable. You can still play the mix.");
        }
      } else if (context.current) await context.current.resume();
      if (playbackRequest.current !== request || audio.current !== el) return;
      if (el.currentTime < previewStart || el.currentTime >= previewEnd - 0.05)
        seek(previewStart);
      await el.play();
      if (playbackRequest.current === request) setError("");
    } catch {
      if (playbackRequest.current !== request) return;
      playbackRequest.current = null;
      setError(
        "Playback could not start. Try again, or reopen this mix from your library.",
      );
    }
  }
  async function save(asNew = false) {
    if (Object.values(rangeEditing).some(Boolean)) {
      setError("Finish entering a valid hook time before saving.");
      focusInvalidHookTime();
      return;
    }
    if (!draft.name.trim()) {
      setError("Give this visualizer a name.");
      return;
    }
    setSaving(true);
    setError("");
    setConflict(false);
    try {
      const result = await request(
        saved && !asNew
          ? "visualizers/" + saved.id
          : "versions/" + versionId + "/visualizers",
        saved && !asNew ? "PATCH" : "POST",
        { ...draft, ...(saved && !asNew ? { revision: saved.revision } : {}) },
      );
      const next = recipeDraft(result);
      setSaved(result);
      setTransfer(null);
      setNoteOrigin("");
      setDraft(next);
      setBaseline(JSON.stringify(next));
      setNotice("Saved to " + feedbackMixLabel(track.versions, version) + ".");
      const savedQuery = new URLSearchParams(contextQuery);
      savedQuery.set("recipe", result.id);
      window.history.replaceState(
        null,
        "",
        location.pathname + "?" + savedQuery,
      );
    } catch (e) {
      setError(e.message);
      setConflict(e.status === 409);
    } finally {
      setSaving(false);
    }
  }
  function back(e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
    if (
      dirty &&
      !window.confirm("Leave without saving your visualizer changes?")
    ) {
      e.preventDefault();
      return;
    }
    leaving.current = true;
  }
  const backQuery = new URLSearchParams(contextQuery);
  const returnMix = backQuery.get("returnMix");
  backQuery.delete("returnMix");
  if (track) { backQuery.set("track", track.id); backQuery.set("mix", returnMix || versionId); }
  else backQuery.delete("returnRecipe");
  if (!draft) backQuery.delete("returnNote");
  const returnAction = backQuery.has("returnNote") ? "Back to note" :
    backQuery.has("returnRecipe") ? "Back to gallery" : null;
  const libraryHref = libraryPath + (backQuery.size ? "?" + backQuery : "");
  if (loading)
    return (
      <main className="studio-state">
        <a href={libraryHref}>Afterbounce</a>
        <div className="studio-loading" />
        <p>Opening your mix…</p>
      </main>
    );
  if (!draft || !version)
    return (
      <main className="studio-state">
        <h1>Unable to open visualizer</h1>
        <p role="alert">{error}</p>
        <a href={libraryHref} className="button primary">
          {returnAction || (version ? "Return to source mix" : "Return to library")}
        </a>
        <footer>Made for MIS325.</footer>
      </main>
    );
  const old = track.current_version_id !== version.id;
  const current = track.versions.find(mix => mix.id === track.current_version_id);
  const mixLabel = feedbackMixLabel(track.versions, version);
  const transferQuery = new URLSearchParams(contextQuery);
  if (saved) transferQuery.set("fromRecipe", saved.id);
  const adjusted = transfer && (transfer.previous.start !== transfer.proposed.start || transfer.previous.end !== transfer.proposed.end);
  const music = draft.settings.musicInfo ?? mixMusic(version);
  const setMusic = patch => appearance({ font:draft.settings.font || "bricolage", musicInfo:{...music,...patch} });
  const barLengths = barPresets(version.bpm, version.duration);
  const previewLabel = auditionMix ? "full mix" : "hook";
  const lookSettings = lookSession ? auditionSettings(draft.settings, lookChoice) : null;
  return (
    <main className="visualizer-studio">
      {guestSource?.error && <p className="form-error" role="alert">{guestSource.error}</p>}
      <audio
        ref={audio}
        crossOrigin="anonymous"
        src={revisedUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = draft.start;
        }}
        onPlay={e => {
          if (comparingHook) pausePreview();
          else if (playbackRequest.current && !e.currentTarget.paused) setPlaying(true);
        }}
        onPause={e => {
          const el = e.currentTarget;
          if (!el.paused) return;
          if (!el.ended) playbackRequest.current = null;
          setPlaying(false);
          setTime(el.currentTime);
        }}
        onEnded={e => {
          const el = e.currentTarget;
          const request = playbackRequest.current;
          // WebKit can dispatch an old ended event after a manual pause or seek.
          if (!request || !el.ended) return;
          if (latest.current.loop && !document.hidden) {
            el.currentTime = previewStart;
            el.play().catch(() => {
              if (playbackRequest.current === request) {
                playbackRequest.current = null;
                setPlaying(false);
              }
            });
          } else {
            playbackRequest.current = null;
            setPlaying(false);
          }
        }}
        onError={() => {
          playbackRequest.current = null;
          setPlaying(false);
          setError("The source audio could not load. Your saved settings are still available.");
        }}
      />
      <header className="studio-header" data-unpinned={hookLayout.unpinHeader || undefined}>
        <a
          href={transfer?.originalHref || libraryHref}
          onClick={back}
          className="studio-back"
          aria-label={transfer ? "Back to original look" : returnAction || "Back to library"}
        >
          <span aria-hidden="true">←</span> {transfer ? "Back to original look" : returnAction || "Library"}
        </a>
        <div className="studio-heading">
          <span>AFTERBOUNCE / VISUALIZER</span>
          <h1>{track.title}</h1>
        </div>
        <div className="studio-save">
          <span role="status">
            {saving
              ? "Saving…"
              : dirty
                ? "Unsaved changes"
                : saved
                  ? hosted
                    ? "Saved to library"
                    : guest ? "Saved in this browser" : "Saved on this Mac"
                  : "New visualizer"}
          </span>
          <button
            className="button primary"
            disabled={saving || (!dirty && !!saved)}
            onClick={() => save()}
          >
            {saving ? "Saving…" : "Save visualizer"}
          </button>
        </div>
      </header>
      {!transfer && <div className="studio-source">
        <div>
          <span className={"source-indicator " + (old ? "old" : "")} />
          <strong>{mixLabel}</strong>
          <span>
            {old ? "Earlier mix" : "Current mix"} ·{" "}
            {preciseTime(version.duration)}
          </span>
        </div>
        <p>
          {noteOrigin || (old
            ? "This visualizer still uses the original source audio."
            : "Your hook and settings stay with this exact mix.")}
        </p>
      </div>}
      {saved && old && current && (
        <div className="studio-reuse">
          <div><span>Current mix</span><strong>{feedbackMixLabel(track.versions, current)}</strong></div>
          <a className="reuse-link" id="reuse-look" ref={transferLink}
            href={(guest ? "/try" : "") + "/visualizer/" + current.id + "?" + transferQuery}
            onClick={event => {
              if (saving) event.preventDefault();
              else back(event);
            }}>Use look on current mix <span aria-hidden="true">→</span></a>
        </div>
      )}
      {transfer && (
        <section className="studio-handoff" aria-labelledby="revision-draft-title">
          <header>
            <h2 id="revision-draft-title" tabIndex={-1} ref={destinationHeading} aria-describedby="revision-draft-range">
              Draft on {mixLabel}
            </h2>
            <span>{old ? "Earlier mix" : "Current mix"} · {preciseTime(version.duration)}</span>
          </header>
          <p>Using “{transfer.name}” from {transfer.sourceLabel}.</p>
          <p id="revision-draft-range">{adjusted ? "Hook adjusted from " + preciseTime(transfer.previous.start) + "–" +
            preciseTime(transfer.previous.end) + " to fit this mix. " : ""}
            Selected hook <strong>{preciseTime(draft.start)}–{preciseTime(draft.end)}</strong>.
          </p>
          <div className="handoff-actions">
            <button type="button" className="adjust-draft-hook" disabled={saving}
              onClick={adjustTransferredHook}>Adjust hook</button>
            <button type="button" className="compare-draft-hook"
              aria-haspopup="dialog" disabled={saving || !originalMix || !revisedUrl}
              onPointerDown={e => e.currentTarget.focus({ preventScroll: true })}
              onClick={openHookComparison}>Compare hook</button>
          </div>
        </section>
      )}
      {comparingHook && originalMix && (
        <HookComparison original={originalMix} revised={version}
          originalLabel={transfer.sourceLabel} revisedLabel={mixLabel}
          start={draft.start} end={draft.end} volume={volume}
          guest={guest} revisedUrl={revisedUrl} onClose={closeHookComparison} />
      )}
      {error && (
        <div className="studio-message error" role="alert">
          {error}
          {conflict && (
            <button className="button secondary" onClick={() => save(true)}>
              Save a separate copy
            </button>
          )}
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="studio-message success" role="status">
          {notice}
        </div>
      )}
      <div className="studio-layout">
        <section
          className="studio-main"
          aria-label="Preview and hook selection"
        >
          <div className="stage-caption">
            <div
              className="preview-scope"
              role="radiogroup"
              aria-label="Preview range"
            >
              <label>
                <input
                  type="radio"
                  name="preview-range"
                  checked={!auditionMix}
                  onChange={() => choosePreview(false)}
                />
                <span>Hook</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="preview-range"
                  checked={auditionMix}
                  onChange={() => choosePreview(true)}
                />
                <span>Full mix</span>
              </label>
            </div>
            <button className="button secondary look-launch" ref={lookTrigger} disabled={saving || exporting || !revisedUrl} onClick={openLookAudition} aria-haspopup="dialog">Audition looks</button>
          </div>
          <div
            className={
              "visualizer-stage aspect-" +
              draft.settings.aspect.replace(":", "-")
            }
          >
            <canvas
              ref={canvas}
              id="studio-artwork" tabIndex={-1}
              role="img"
              aria-label={
                (visualizerStyles[draft.settings.style]?.name || "Orbit") +
                " audio-reactive visualizer preview for " +
                draft.settings.title
              }
            />
            {!playing && (
              <button
                className="stage-play"
                onClick={() => {
                  transport.current?.focus();
                  play();
                }}
                aria-label={`Play ${previewLabel} preview`}
              >
                <span aria-hidden="true">▶</span>
              </button>
            )}
          </div>
          <input
            className="preview-scrubber"
            aria-label="Preview position"
            type="range"
            min={previewStart}
            max={previewEnd}
            step=".01"
            value={Math.max(previewStart, Math.min(time, previewEnd))}
            aria-valuetext={preciseTime(time)}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <div className="preview-transport">
            <button
              ref={transport}
              className="button secondary"
              onClick={play}
              aria-label={`${playing ? "Pause" : "Play"} ${previewLabel}`}
            >
              {playing ? "Pause" : `Play ${previewLabel}`}
            </button>
            <span className="preview-clock">
              {preciseTime(time)} <span>/ {preciseTime(previewEnd)}</span>
            </span>
            {auditionMix ? (
              <button
                className="place-hook"
                onClick={setHookAtPlayhead}
                disabled={saving}
              >
                Set hook at playhead
              </button>
            ) : (
              <label className="loop-setting">
                <input
                  type="checkbox"
                  checked={loop}
                  onChange={(e) => setLoop(e.target.checked)}
                />
                Loop hook
              </label>
            )}
            <label className="studio-volume">
              Volume
              <input
                aria-label="Preview volume"
                type="range"
                min="0"
                max="1"
                step=".05"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
              />
            </label>
          </div>
          <section className="hook-editor" aria-labelledby="hook-title">
            <div className="hook-heading">
              <div>
                <h2 id="hook-title">Hook selection</h2>
              </div>
              <span className="hook-length">
                {(draft.end - draft.start).toFixed(1)}{" "}
                <small>seconds selected</small>
              </span>
            </div>
            <HookTimeline
              version={version}
              range={draft}
              time={time}
              onRange={applyRange}
              onSeek={(position) =>
                seek(Math.max(previewStart, Math.min(position, previewEnd)))
              }
              disabled={saving}
            />
            <div className="hook-controls">
              <TimeField
                key={"start-" + rangeEpoch}
                inputRef={hookStartField}
                label="Start"
                invalid={typeof rangeEditing.start === "string"}
                value={draft.start}
                min={0}
                max={draft.end - Math.min(0.5, version.duration)}
                disabled={saving}
                onEditing={(editing) =>
                  setRangeEditing((current) => ({ ...current, start: editing }))
                }
                onCommit={value => {
                  const range = resizeHook(draft, "start", value, version.duration);
                  updateRange(range);
                  if (transfer && !auditionMix && audio.current?.paused) seek(range.start);
                }}
              />
              <span className="range-dash">—</span>
              <TimeField
                key={"end-" + rangeEpoch}
                label="End"
                invalid={typeof rangeEditing.end === "string"}
                value={draft.end}
                min={draft.start + Math.min(0.5, version.duration)}
                max={version.duration}
                disabled={saving}
                onEditing={(editing) =>
                  setRangeEditing((current) => ({ ...current, end: editing }))
                }
                onCommit={(value) =>
                  updateRange(resizeHook(draft, "end", value, version.duration))
                }
              />
              {transfer && (
                <div ref={hookLayout.actions} className="hook-local-actions" data-audition={!auditionMix && hookLayout.compact || undefined}>
                  {!auditionMix && hookLayout.compact && (
                    <button type="button" className="button secondary hook-audition"
                      onPointerDown={event => event.currentTarget.focus({ preventScroll: true })}
                      onClick={play}>
                      {playing ? "Pause audition" : "Audition hook"}
                    </button>
                  )}
                  <button type="button" className="button secondary hook-local-compare" ref={hookLayout.compare}
                    aria-label="Compare hook at edited times" aria-haspopup="dialog" disabled={saving || !originalMix || !revisedUrl}
                    onPointerDown={event => event.currentTarget.focus({ preventScroll: true })}
                    onClick={openHookComparison}>Compare hook</button>
                </div>
              )}
              <div className="hook-presets">
                {[15, 30].map((n) => (
                  <button
                    disabled={saving}
                    key={n}
                    onClick={() =>
                      applyRange(presetHook(draft.start, n, version.duration))
                    }
                  >
                    {n}s
                  </button>
                ))}
                <button
                  disabled={saving}
                  onClick={() =>
                    applyRange({ start: 0, end: version.duration })
                  }
                >
                  Full mix
                </button>
              </div>
            </div>
            {["Start", "End"].map(label => {
              const issue = rangeEditing[label.toLowerCase()];
              return typeof issue === "string" && (
                <p key={label} className="hook-time-error" id={"time-error-" + label} role="alert">{issue}</p>
              );
            })}
            {barLengths.length > 0 && (
              <div
                className="bar-lengths"
                role="group"
                aria-label={`Hook length in four-beat bars at ${version.bpm} BPM`}
              >
                <span className="bar-meter">4/4 · {version.bpm} BPM</span>
                <div className="hook-presets">
                  {barLengths.map(({ bars, seconds }) => (
                    <button
                      key={bars}
                      type="button"
                      disabled={saving}
                      title={`${bars === 1 ? "1 bar" : bars + " bars"} · ${roundTime(seconds)} seconds`}
                      aria-pressed={
                        Math.abs(draft.end - draft.start - seconds) < 0.00005
                      }
                      onClick={() =>
                        applyRange(
                          presetHook(draft.start, seconds, version.duration),
                        )
                      }
                    >
                      {bars} {bars === 1 ? "bar" : "bars"}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="hook-help">
              Drag the edges to trim, or drag the selection to move it. Arrow
              keys fine-tune; Shift moves one second.
            </p>
          </section>
        </section>
        <aside className="studio-inspector" aria-label="Visualizer settings">
          <fieldset disabled={saving}>
            <legend className="appearance-legend">Appearance</legend>
            <div className="inspector-section">
              <label className="response-control">Audio response
                <select value={draft.settings.response || "classic"} onChange={e => appearance({ response: e.target.value })}>
                  <option value="dynamic">Dynamic · emphasize hits</option>
                  <option value="classic">Classic · smooth spectrum</option>
                </select>
              </label>
              <label className="intensity-label" htmlFor="motion-intensity">
                Motion intensity
                <span>{Math.round(draft.settings.intensity * 100)}%</span>
              </label>
              <input
                id="motion-intensity"
                aria-label="Motion intensity"
                type="range"
                min="0"
                max="1"
                step=".05"
                value={draft.settings.intensity}
                onChange={(e) =>
                  appearance({ intensity: Number(e.target.value) })
                }
              />
              <div className="intensity-captions">
                <span>Subtle</span>
                <span>Expressive</span>
              </div>
            </div>
            <label className="animate-setting">
              <input
                type="checkbox"
                checked={animate}
                onChange={(e) => setAnimate(e.target.checked)}
              />
              Animate preview
            </label>
            <details className="type-details" open>
              <summary>Titles & credits</summary>
              <label className="response-control title-face">Title font
                <select value={draft.settings.font || ""} onChange={e=>appearance({font:e.target.value})}>
                  {!draft.settings.font && <option value="">Original poster</option>}
                  {Object.entries(titleFaces).map(([id,face])=><option key={id} value={id}>{face.name}</option>)}
                </select>
              </label>
              <div className="display-face-choices" role="group" aria-label="Audition display fonts">
                {displayFaces.map(id=>{
                  const face=titleFaces[id];
                  return <button type="button" key={id} aria-label={"Use "+face.name}
                    aria-pressed={draft.settings.font===id} onClick={()=>appearance({font:id})}>
                    <span aria-hidden="true" style={{fontFamily:'"'+face.family+'"',fontWeight:face.weight,fontStyle:face.italic?"italic":"normal"}}>Aa</span>{face.name}
                  </button>;
                })}
              </div>
              <a className="studio-jump" href="#studio-artwork">View artwork ↑</a>
              <p className="title-placement">{draft.settings.font ? compositions[draft.settings.style]?.[6] : "Choose a font to fit the titles to this style."}</p>
              <label className="title-toggle">
                <input
                  type="checkbox"
                  checked={draft.settings.showTitle}
                  onChange={(e) => appearance({ showTitle: e.target.checked })}
                />
                Show title and credit
              </label>
              <label className="studio-field">
                Title
                <input
                  maxLength={80}
                  value={draft.settings.title}
                  onChange={(e) => appearance({ title: e.target.value })}
                />
              </label>
              <label className="studio-field">
                Credit or subtitle
                <input
                  maxLength={100}
                  placeholder="Artist · producer · a little context"
                  value={draft.settings.subtitle}
                  onChange={(e) => appearance({ subtitle: e.target.value })}
                />
              </label>
              <fieldset className="visualizer-music">
                <legend>BPM &amp; key</legend>
                <p>Use the mix details or change them for this video.</p>
                <label className="title-toggle"><input type="checkbox" checked={music.showBpm}
                  onChange={e=>setMusic({showBpm:e.target.checked})}/>Show BPM</label>
                {music.showBpm && <label className="studio-field">Tempo (BPM)
                  <input type="number" min="20" max="300" step="any" value={music.bpm ?? ""} placeholder="Enter tempo"
                    onChange={e=>setMusic({bpm:e.target.value===""?null:Number(e.target.value)})}/></label>}
                <label className="title-toggle"><input type="checkbox" checked={music.showKey}
                  onChange={e=>setMusic({showKey:e.target.checked})}/>Show key</label>
                {music.showKey && <label className="studio-field">Musical key
                  <input type="text" maxLength={16} value={music.key} placeholder="e.g. F♯ minor"
                    onChange={e=>setMusic({key:e.target.value})}/></label>}
              </fieldset>
            </details>
            <div className="inspector-section">
              <h3>Motion style</h3>
              <div className="style-options">
                {Object.entries(visualizerStyles).map(([id, s]) => (
                  <button
                    key={id}
                    aria-pressed={draft.settings.style === id}
                    onClick={() => appearance({ style: id, ...(!draft.settings.font && auditionLooks[id]?.settings.font ? {font:auditionLooks[id].settings.font} : {}) })}
                  >
                    <StyleSample style={id} palette={draft.settings.palette} />
                    <span>
                      <strong>{s.name}</strong>
                      <small>{s.detail}</small>
                    </span>
                    <span className="option-radio" />
                  </button>
                ))}
              </div>
            </div>
            <div className="inspector-section">
              <h3>Palette</h3>
              <div className="palette-options">
                {COLORS.map(([id, label, color]) => (
                  <button
                    key={id}
                    aria-label={label + " palette"}
                    aria-pressed={draft.settings.palette === id}
                    onClick={() => appearance({ palette: id })}
                  >
                    <span style={{ background: color }} />
                    <small>{label}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="inspector-section">
              <h3>Frame</h3>
              <div className="aspect-options">
                {Object.keys(frameSizes).map((aspect) => (
                  <button
                    key={aspect}
                    aria-pressed={draft.settings.aspect === aspect}
                    onClick={() => appearance({ aspect })}
                  >
                    <span
                      className="aspect-box"
                      style={{ aspectRatio: aspect.replace(":", "/") }}
                    />
                    <span>{aspect}</span>
                  </button>
                ))}
              </div>
              <label className="animate-setting">
                <input
                  type="checkbox"
                  checked={draft.settings.edgeToEdge === true}
                  onChange={(e) => appearance({ edgeToEdge: e.target.checked })}
                />
                Edge-to-edge artwork
              </label>
            </div>

            <div className="inspector-section save-details">
              <label className="studio-field">
                Visualizer name
                <input
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <p>
                {saved ? "Saved with " : "Saves to "}<strong>{mixLabel}</strong>. Uploading a new mix
                won’t change this visualizer.
              </p>
              {saved && (
                <button className="text-button" onClick={() => save(true)}>
                  Save as a new visualizer
                </button>
              )}
            </div>
          </fieldset>
          {saved && (
            <ExportPanel
              key={version.id}
              sourceUrl={revisedUrl}
              dirty={dirty}
              recipe={saved}
              pausePreview={pausePreview}
              onRecording={setExporting}
            />
          )}
          {!saved && (
            <p className="export-hint">
              Save your visualizer to export a video.
            </p>
          )}
        </aside>
      </div>
      {lookSession && <LookAudition session={lookSession} canvas={lookCanvas} choice={lookChoice}
        lookName={visualizerStyles[lookSettings.style]?.name || "Current look"}
        settings={lookSettings} changed={Boolean(auditionLooks[lookChoice] &&
          Object.entries(auditionLooks[lookChoice].settings).some(([key,value]) => draft.settings[key] !== value))}
        onChoose={setLookChoice} onFinish={finishLookAudition} playing={playing} play={play}
        replay={() => { seek(lookSession.start); if (!playbackRequest.current) play(); }}
        time={time} volume={volume} setVolume={setVolume} animate={animate} error={error} />}
      <footer className="studio-footer">
        <span>Made for MIS325.</span>
        <span>{hosted ? "Private library" : guest ? "Guest library" : "Local library"}</span>
      </footer>
    </main>
  );
}
