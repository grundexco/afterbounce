"use client";
import useDiscussion from "./use-discussion";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "./visualizer/visualizer.css";
import AccountMenu from "./account-menu";
import "./workspace-navigation.css";
import ReviewQueueRows from "./library/review-queue-rows";
import ProjectLinkDialog from "./library/project-link-dialog";
import ProjectOrderEditor from "./library/project-order-editor";
import ProducerTrackSheet, { TrackLayoutPicker } from "./library/producer-track-sheet";
import { feedbackMixLabel, formatCueTime as formatTime, formatNoteTime, reviewQueue } from "../lib/review-queue.mjs";
import MixChangeField from "./mix-change-field";
import MixApproval from "./mix-approval";
import { wholeNote, wholeMark } from "./projects/store";
import MixSequence from "./review/mix-sequence";
import RevisionBrief from "./review/revision-brief";
import { linkedComparisonTarget } from "../lib/revision-brief.mjs";
import "./review/review-room.css";
import MixComparison from "./mix-comparison";
import TrackShareDialog from "./share/track-share-dialog";
import CommentThread, { useReplyDraft } from "./share/comment-thread";
import TimelineComments from "./share/timeline-comments";
import SavedVisualizers from "./visualizer/saved-visualizers";
import { useWorkspacePhoto } from "./account/use-workspace-photo";
import {
  FolderIcon,
  ImportSurface,
  ProjectForm,
  ProjectShelf,
  useAudioDrop,
} from "./library/project-browser";
import { useLocalProducerName } from "./local-profile";
import { guestApi, SampleWorkspace, useGuestAudio, watchGuestLibrary } from "../lib/guest-api";
import { sampleWorkspaceRequest, sampleReviewRequest } from "../lib/guest-library.mjs";
import { reviewMixes, sampleProducerPath, sampleTrackId } from "../lib/sample-review.mjs";
import "./demo/review.css";
import UploadForm from "./upload/upload-form";
import { splitMood, withMood } from "../lib/audio-metadata.mjs";
import { uploadHostedAudio } from "../lib/hosted-upload";
import {
  defaultView,
  defaultLibraryView,
  readLibraryView,
  readTrackLayout,
  rememberTrackLayout,
  trackLayoutKey,
  rememberLibraryView,
  clearLibraryViews,
} from "../lib/library-view.mjs";
import { saveSettingsReturn, workspaceResumePlace, workspaceReturnHref } from "../lib/settings-return.mjs";
import { onboardingPath, workspacePath } from "../lib/supabase/destination.js";
import { guestResetKey } from "../lib/producer-profile.mjs";
import { preciseTime } from "../lib/hook-range";
import { bindDevicePlayback } from "../lib/device-playback.mjs";

const playbackError =
  "Playback could not start. Reload this mix or try another audio export.";

function Icon({ name, size = 20 }) {
  const paths = {
    play: <path d="m9 5 11 7-11 7Z" />,
    pause: (
      <>
        <path d="M8 5v14M16 5v14" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    library: (
      <>
        <rect x="4" y="4" width="5" height="16" rx="1" />
        <path d="M13 4v16M18 4l3 16" />
      </>
    ),
    link: (
      <>
        <path
          d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0"
          transform="translate(0 0) scale(.95)"
        />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" />
      </>
    ),
    chat: (
      <path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3Z" />
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    download: <path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" />,
    edit: (
      <>
        <path d="m16 3 5 5-12 12-6 1 1-6ZM13 6l5 5" />
      </>
    ),
    volume: (
      <>
        <path d="m3 9 5 0 5-5v16l-5-5H3Z" />
        <path d="M17 8a7 7 0 0 1 0 8" />
      </>
    ),
    back: <path d="m13 6-6 6 6 6M7 12h13" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.library}
    </svg>
  );
}
const date = (s) =>
  new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const swatches = ["copper", "sage", "violet", "gold", "blue"];
const collectionLabels = {
  all: "All tracks",
  shared: "Shared tracks",
  review: "Needs review",
};

function Cover({ track, small = false }) {
  const canvas = useRef(null);
  // A track keeps its printed sleeve when its current mix changes.
  const original = track.versions.at(-1);
  const seed = [...track.id].reduce(
    (sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0,
    0,
  );
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    const peaks = original?.peaks;
    if (!ctx || !peaks?.length) return;
    ctx.clearRect(0, 0, 256, 256);
    const phase = ((seed % 360) * Math.PI) / 180;
    const lines = 24;
    for (let line = 0; line < lines; line++) {
      const depth = line / lines;
      ctx.beginPath();
      for (let x = -4; x <= 260; x += 2) {
        const sample = Math.floor((Math.max(0, x) / 256) * (peaks.length - 1));
        const amplitude = peaks[(sample + line) % peaks.length];
        const ridge = Math.sin(x / 50 + phase + depth * 2);
        const y = 54 + line * 7 + ridge * (20 + 16 * depth) - amplitude * 22;
        if (x === -4) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(253,245,220," + (0.36 + depth * 0.54) + ")";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }, [original?.peaks, seed]);
  return (
    <div
      aria-hidden="true"
      className={
        "cover " + swatches[seed % swatches.length] + (small ? " small" : "")
      }
    >
      <canvas ref={canvas} width="256" height="256" />
    </div>
  );
}
async function networkApi(url, method = "GET", data) {
  const r = await fetch("/api/" + url, {
    method,
    headers:
      data instanceof FormData
        ? {}
        : data
          ? { "Content-Type": "application/json" }
          : {},
    body:
      data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  if (!r.ok) {
    const result = await r.json().catch(() => ({}));
    const error = new Error(
      result.error || "Could not reach the library. Try again.",
    );
    error.status = r.status;
    throw error;
  }
  return r.json();
}

function Modal({ title, onClose, children }) {
  const ref = useRef();
  const titleId = useId();
  useLayoutEffect(() => {
    const el = ref.current,
      previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      aria-labelledby={titleId}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function Workspace(props) {
  return (
    <SampleWorkspace.Provider value={Boolean(props.sample)}>
      <WorkspaceView {...props} />
    </SampleWorkspace.Provider>
  );
}

function TrackPlayback({ linked, children }) {
  return linked ? <div className="listen-deck">{children}</div> : children;
}

function listenerText(note) {
  return wholeNote(note) ? note.body.slice(wholeMark.length) : note.body;
}

function WorkspaceView({
  shareToken,
  initialTarget = null,
  hosted = false,
  guest = false,
  canSignIn = true,
  account = null,
  sample = false,
  sampleRole = null,
}) {
  const sampleListener = sampleRole === "listener";
  const shared = sampleListener || Boolean(shareToken);
  const [linkTarget, setLinkTarget] = useState(initialTarget);
  const linkedSeekHandled = useRef(false);
  const api = sampleRole ? sampleReviewRequest : sample ? sampleWorkspaceRequest : guest ? guestApi : networkApi;
  const studioPath = guest ? "/try/visualizer/" : "/visualizer/";
  const localProfile = useLocalProducerName(!hosted && !shared && !guest);
  const displayName = hosted
    ? account?.displayName || "Producer"
    : guest
      ? "Guest producer"
      : localProfile.name;
  const [tracks, setTracks] = useState([]),
    [selected, setSelected] = useState(null),
    [versionId, setVersionId] = useState(initialTarget?.mix ?? null),
    [comparisonId, setComparisonId] = useState(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [syncError, setSyncError] = useState(""),
    [toast, setToast] = useState("");
  const owner = sample ? "sample" : guest ? "guest" : account?.id || "local";
  const photo = useWorkspacePhoto(shared || sample ? null : owner);
  const [options, setOptions] = useState(defaultView);
  const [trackLayout, setTrackLayout] = useState("sheet");
  const { query, sort, tagFilter } = options;
  const [filter, setFilter] = useState("all"),
    [modal, setModal] = useState(null);
  const [comparisonEntry, setComparisonEntry] = useState(null);
  const [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [previewScrub, setPreviewScrub] = useState(false),
    [volume, setVolume] = useState(0.75);
  const defaultAuthor = shared
    ? ""
    : !hosted && displayName === "Michael Grund"
      ? "Michael"
      : displayName.slice(0, 60);
  const [author, setAuthor] = useState(defaultAuthor),
    [note, setNote] = useState(""),
    [noteTime, setNoteTime] = useState(null);
  const [posting, setPosting] = useState(false),
    [showResolved, setShowResolved] = useState(false),
    [activeNoteId, setActiveNoteId] = useState(null),
    [reviewNoteId, setReviewNoteId] = useState(null),
    [studioReturnId, setStudioReturnId] = useState(null),
    [galleryReturn, setGalleryReturn] = useState(null),
    [fromMixId, setFromMixId] = useState(null),
    [busy, setBusy] = useState(false);
  const [wholeVersion,setWholeVersion]=useState(false);
  useEffect(()=>setWholeVersion(false),[versionId]);
  const lastDefaultAuthor = useRef(defaultAuthor);
  useEffect(() => {
    const previous = lastDefaultAuthor.current;
    lastDefaultAuthor.current = defaultAuthor;
    setAuthor((current) => (current === previous ? defaultAuthor : current));
  }, [defaultAuthor]);
  const audio = useRef(null),
    loadSequence = useRef(0),
    leavingNotes = useRef(false),
    noteScope = useRef(null),
    noteTrigger = useRef(null),
    compareResume = useRef(null);
  const activeLocation = useRef("");
  const returnedPosition = useRef(null);
  const sheetPlayback = useRef(null);
  // History entries carry the visit ID. The recording and clock stay in this document.
  const sheetVisit = useRef(null);
  const [restoredPreview, setRestoredPreview] = useState(null);
  const [sheetOrigin, setSheetOrigin] = useState(null);
  const focusDestination = useRef(null);
  const collectionHeading = useRef(null);
  const librarySearch = useRef(null);
  const mixHeading = useRef(null);
  const selectedNotePanel = useRef(null);
  const lastReviewRow = useRef(null);
  const noteFocus = useRef(null);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [browsing, setBrowsing] = useState(true);
  const [initialFiles, setInitialFiles] = useState([]);
  const ledgerDrop = useAudioDrop(startImport);
  const currentProject = projects.find((p) => p.id === projectId);
  const projectTracks = useMemo(() => {
    if (!projectId) return tracks;
    const ids = currentProject?.track_ids || [];
    if (sort === "project") {
      const byId = new Map(tracks.map(t => [t.id, t]));
      return ids.map(id => byId.get(id)).filter(Boolean);
    }
    const members = new Set(ids);
    return tracks.filter(t => members.has(t.id));
  }, [tracks, currentProject, projectId, sort]);
  const track = shared
    ? tracks[0]
    : browsing
      ? null
      : tracks.find((t) => t.id === selected);
  const filedUnder =
    track && projects.find((p) => p.track_ids.includes(track.id));
  const version =
    track?.versions.find((v) => v.id === versionId) ||
    track?.versions.find((v) => v.id === track.current_version_id);
  const guestCopyHref = guest && !sample && canSignIn && track && version
    ? workspacePath("/guest-copy/" + track.id, { mix: version.id })
    : null;
  const canComment = sampleRole !== "producer" && (!shared || track?.allow_comments !== false);
  const replyEditor = useReplyDraft(version?.id);
  const hasDraft = !!(canComment && note) || replyEditor.dirty;
  const MixSectionHeading = "h2";
  let linkMessage = linkTarget?.message;
  if (linkTarget?.mix && version) {
    if (version.id !== linkTarget.mix)
      linkMessage = "The linked mix isn’t available here. The latest mix is open from the start.";
    else if (linkTarget.at !== null && linkTarget.at >= version.duration)
      linkMessage = "The linked timestamp is outside this mix. The mix is open from the start.";
  }
  const reviewMix = sampleRole && reviewMixes.find(mix => mix.id === version?.id);
  // Scale only the waveform drawing. Playback uses the measured per-mix trim.
  const peaks = useMemo(() => {
    if (!reviewMix) return version?.peaks;
    const max = Math.max(...version.peaks) || 1;
    return version.peaks.map(value => value / max);
  }, [reviewMix, version?.peaks]);
  const guestSource = useGuestAudio(guest && !sampleRole ? version?.id : null);
  const activeMixLabel = version ? feedbackMixLabel(track.versions, version) : "";
  const startPlayback = useCallback(async (el) => {
    try {
      await el.play();
      if (audio.current === el)
        setError((current) => (current === playbackError ? "" : current));
    } catch (err) {
      if (audio.current === el && err?.name !== "AbortError") setError(playbackError);
    }
  }, []);
  const trackTitle = track?.title;
  const comparing = modal === "compare";
  const attachAudio = useCallback((element) => {
    audio.current = element;
    const unbind = !comparing && bindDevicePlayback(element, {
      title: trackTitle, mix: activeMixLabel, play: startPlayback,
    });
    return () => {
      if (unbind) unbind();
      audio.current = null;
    };
  }, [trackTitle, activeMixLabel, startPlayback, comparing]);
  const addressedFeedback = useMemo(() => {
    if (!version?.addressed_comment_id) return null;
    for (const mix of track.versions) {
      if (mix.id === version.id) continue;
      const comment = mix.comments.find((c) => c.id === version.addressed_comment_id);
      if (comment) return { mix, comment };
    }
    return null;
  }, [track, version]);
  const returnMix = useMemo(() => {
    if (!fromMixId || !version) return null;
    const from = track.versions.find((v) => v.id === fromMixId);
    return from && version.comments.some((c) => c.id === from.addressed_comment_id)
      ? from : null;
  }, [track, version, fromMixId]);
  const cueId = studioReturnId || reviewNoteId;
  const reviewCue = version?.id === versionId
    ? version?.comments.find((c) => c.id === cueId && (studioReturnId
        ? Number.isFinite(c.time) && c.time >= 0 && c.time <= version.duration
        : !c.resolved || c.id === returnMix?.addressed_comment_id))
    : null;
  noteScope.current = {
    versionId: version?.id,
    trackId: track?.id,
    body: note,
    hasDraft,
    cueId,
    sheetOrigin,
  };
  const refresh = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const [data, folders] = shared
        ? [[await api(sampleListener ? "tracks/" + sampleTrackId : "shared/" + shareToken)], []]
        : await Promise.all([api("library"), api("projects")]);
      if (sequence === loadSequence.current) {
        setTracks(data);
        setProjects(folders);
        setSyncError("");
      }
      return folders;
    } catch (err) {
      if (sequence === loadSequence.current) {
        setSyncError(err.message);
        if ([401, 403, 404].includes(err.status)) {
          audio.current?.pause();
          setTracks([]);
          setProjects([]);
          setModal(null);
        }
      }
      throw err;
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [api, shareToken, shared, sampleListener]);
  const broadcastNote=useDiscussion(hosted&&!guest&&!sampleListener?version?.id:null,refresh);
  const restoreNoteAudition = useCallback(async visit => {
    if (!visit.preview) return;
    const { trackId, mixId } = visit.preview;
    // Another tab can publish a revision between library polls. Check the owner’s
    // current mix before allowing the library player to request any recording.
    try {
      const current = await api("tracks/" + trackId);
      if (sheetVisit.current === visit && current.current_version_id === mixId)
        setRestoredPreview(visit.preview);
    } catch {
      // The track may be gone or offline. The library stays available to play manually.
    }
  }, [api]);
  useEffect(() => {
    if (!shared) {
      sheetVisit.current = null;
      const params = new URLSearchParams(window.location.search);
      const readLocation = (event, fromHistory = false) => {
        if (event && window.history.state?.afterbounceResumeGallery) return;
        if (
          event &&
          noteScope.current?.hasDraft &&
          !window.confirm("Discard the unsent note and leave this mix?")
        ) {
          window.history.pushState({
            afterbounceReviewRow: lastReviewRow.current,
            afterbounceSheetOrigin: noteScope.current.sheetOrigin,
          }, "", activeLocation.current);
          return;
        }
        const query = new URLSearchParams(window.location.search);
        const place = query.has("resume") ? workspaceResumePlace(owner, query) : null;
        if (query.has("resume")) {
          window.history.replaceState({
            ...window.history.state,
            afterbounceSheetOrigin: place?.sheetOrigin || null,
            afterbounceReviewRow: place?.reviewRow || null,
          }, "", workspaceReturnHref(owner, place));
          returnedPosition.current = place;
          setRestoredPreview(place?.sheetPreview || null);
        } else if (event) {
          returnedPosition.current = null;
          setRestoredPreview(null);
        }
        const previousOrigin = noteScope.current?.trackId && noteScope.current.sheetOrigin;
        const state = window.history.state;
        activeLocation.current = window.location.href;
        if (event) setModal(null);
        const search = new URLSearchParams(window.location.search);
        const folder = search.get("project") || "";
        const view = Object.hasOwn(collectionLabels, search.get("view"))
          ? search.get("view")
          : "all";
        const exactMix = search.get("mix") && search.get("track");
        const studioNote = exactMix && search.get("returnNote");
        const cue = !studioNote && exactMix ? search.get("note") : null;
        const recipe = exactMix && !studioNote && !cue && search.get("returnRecipe");
        // Native Back restores the library entry, whose selected mix can differ from the artwork's source.
        const origin = state?.afterbounceGalleryOrigin;
        const nativeTile = (event || fromHistory || state?.afterbounceResumeGallery) &&
          origin?.track === search.get("track") ? origin : null;
        const tile = recipe ? { mix: search.get("mix"), recipe } : nativeTile;
        setGalleryReturn(tile);
        if (studioNote) {
          compareResume.current = null;
          audio.current?.pause();
        }
        setStudioReturnId(studioNote);
        const originRow = view === "review" && state?.afterbounceReviewRow;
        const returning = !search.get("track") && previousOrigin?.folder === folder &&
          previousOrigin.view === view ? previousOrigin : null;
        const detailOrigin = state?.afterbounceSheetOrigin;
        const visit = sheetVisit.current;
        if (visit && event) {
          if (returning?.visitId === visit.id && state?.afterbounceSheetVisit === visit.id) {
            restoreNoteAudition(visit);
          } else if (search.get("track") && detailOrigin?.visitId === visit.id && sheetPlayback.current) {
            // Forward into the same note captures any new audition made since Back.
            sheetVisit.current = { id: visit.id, preview: sheetPlayback.current.getSnapshot() };
          } else {
            sheetVisit.current = null;
          }
        }
        setSheetOrigin(search.get("track") ? detailOrigin || null : returning);
        if (tile) {
          focusDestination.current = null;
        } else if (event || cue || studioNote || place) {
          focusDestination.current = {
            row: returning?.trackId || place?.sheetPreview?.trackId || noteScope.current?.trackId,
            queueRow: originRow || lastReviewRow.current,
            cue,
            studioNote,
          };
        }
        if (view === "review" && (originRow || cue)) lastReviewRow.current = originRow || cue;
        setReviewNoteId(cue);
        setFromMixId(search.get("fromMix"));
        setProjectId(folder);
        setFilter(view);
        setOptions(readLibraryView(owner, folder, view));
        setSelected(search.get("track"));
        setVersionId(search.get("mix"));
        setBrowsing(!search.get("track"));
      };
      readLocation(null, performance.getEntriesByType("navigation")[0]?.type === "back_forward");
      function restoreCachedPage(event) {
        if (!event.persisted || !window.history.state?.afterbounceGalleryOrigin) return;
        // PrivateSession revalidates a cached account by reloading the document.
        if (hosted && !guest) {
          window.history.replaceState({ ...window.history.state, afterbounceResumeGallery: true }, "");
          return;
        }
        leavingNotes.current = false;
        readLocation(null, true);
      }
      setTrackLayout(readTrackLayout(owner));
      window.addEventListener("popstate", readLocation);
      window.addEventListener("pageshow", restoreCachedPage);
      const start = params.get("start");
      if (!sample && (start === "upload" || start === "demo")) {
        setModal(start);
        const url = new URL(window.location.href);
        url.searchParams.delete("start");
        window.history.replaceState(window.history.state, "", url);
      }
      function storageChanged(event) {
        if (event.key === trackLayoutKey(owner) || event.key === null || (guest && !sample && event.key === guestResetKey)) {
          setTrackLayout(readTrackLayout(owner));
        }
        if (guest && !sample && (event.key === guestResetKey || event.key === null)) {
          clearLibraryViews(owner);
          const location = new URLSearchParams(window.location.search);
          setOptions(defaultLibraryView(location.get("project"), location.get("view") || "all"));
        }
      }
      window.addEventListener("storage", storageChanged);
      return () => {
        window.removeEventListener("popstate", readLocation);
        window.removeEventListener("pageshow", restoreCachedPage);
        window.removeEventListener("storage", storageChanged);
      };
    }
  }, [shared, owner, guest, hosted, sample, restoreNoteAudition]);
  useEffect(() => {
    let active = true;
    let timer;
    const poll = async () => {
      try {
        await refresh();
      } catch (err) {
        if (shared && [401, 403, 404].includes(err.status)) return;
      }
      if (!guest && active) timer = setTimeout(poll, 5000);
    };
    const unsubscribe = guest ? watchGuestLibrary(poll) : undefined;
    poll();
    return () => {
      unsubscribe?.();
      active = false;
      ++loadSequence.current;
      clearTimeout(timer);
    };
  }, [guest, refresh, shared]);
  useEffect(() => {
    if (track && !versionId) setVersionId(track.current_version_id);
  }, [track, versionId]);
  useEffect(() => {
    const pending = compareResume.current;
    const position = pending && pending.id === version?.id ? pending.time : reviewCue?.time ?? linkTarget?.at;
    setTime(sampleRole ? position ?? 0 : 0);
    setPlaying(false);
    setPreviewScrub(false);
    setNote("");
    setNoteTime(null);
    setShowResolved(false);
    setActiveNoteId(null);
    noteTrigger.current = null;
  }, [version?.id]);
  useEffect(() => {
    if (cueId && version && !reviewCue && (studioReturnId || version.id === versionId)) {
      setReviewNoteId(null);
      if (studioReturnId) {
        setActiveNoteId(null);
        setVersionId(version.id);
        setToast(version.id === versionId ? "This note is no longer available on this mix." :
          "The source mix is unavailable. The current mix is open.");
        if (audio.current?.readyState >= 1) audio.current.currentTime = 0;
        setTime(0);
      } else {
        setActiveNoteId((current) => current === cueId ? null : current);
        if (sampleRole) setError("This note isn’t on this mix in this browser. Reopen it where you posted it.");
      }
      writeLocation(projectId, filter, track.id, version.id, true);
      return;
    }
    if (!reviewCue) return;
    setActiveNoteId(reviewCue.id);
    const el = audio.current;
    if (el?.readyState >= 1 && returnedPosition.current?.mix !== version.id) {
      el.currentTime = Math.min(reviewCue.time, el.duration);
      setTime(el.currentTime);
    }
  }, [cueId, studioReturnId, version?.id, reviewCue?.id, reviewCue?.time]);
  useEffect(() => {
    if (reviewCue?.resolved && (returnMix || studioReturnId)) setShowResolved(true);
  }, [reviewCue?.id, reviewCue?.resolved, returnMix?.id, studioReturnId]);
  useEffect(() => {
    if (audio.current) audio.current.volume = volume * (reviewMix?.trim ?? 1);
  }, [volume, version?.id, reviewMix]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    const warn = (e) => {
      if (hasDraft && !leavingNotes.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasDraft]);
  function guardLeave(e, galleryOrigin = null) {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button > 0
    )
      return false;
    if (hasDraft && !window.confirm("Leave without saving your note?")) {
      e.preventDefault();
      return false;
    }
    leavingNotes.current = true;
    sheetVisit.current = null;
    if (galleryOrigin || window.history.state?.afterbounceGalleryOrigin) {
      const state = { ...window.history.state };
      if (galleryOrigin) state.afterbounceGalleryOrigin = galleryOrigin;
      else delete state.afterbounceGalleryOrigin;
      window.history.replaceState(state, "");
    }
    return true;
  }
  function leaveForPreferences(event) {
    if (!guardLeave(event)) return;
    const token = saveSettingsReturn(owner, {
      project: projectId, view: filter, track: track?.id, mix: version?.id,
      note: reviewNoteId, fromMix: fromMixId,
      time: audio.current?.readyState >= 1 ? audio.current.currentTime : null,
      sheetOrigin, reviewRow: lastReviewRow.current,
      sheetPreview: sheetPlayback.current?.getSnapshot(),
    });
    if (token) {
      const destination = new URL(event.currentTarget.href);
      destination.searchParams.set("workspace", token);
      event.currentTarget.href = destination.href;
    }
  }
  function writeLocation(folder, view, item, mix, replace = false, cue = null, fromMix = null) {
    if (shared) return;
    setStudioReturnId(null);
    setGalleryReturn(null);
    returnedPosition.current = null;
    setRestoredPreview(null);
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries({
      project: folder,
      view: view === "all" ? "" : view,
      track: item,
      mix,
      note: cue,
      returnNote: null,
      returnRecipe: null,
      fromMix,
    })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (!item) sheetVisit.current = null;
    if (url.href !== window.location.href) {
      // Carry the originating control on this detail entry through mix changes and reloads.
      const previous = window.history.state?.afterbounceSheetOrigin;
      let state = null;
      if (item && view === "review") {
        sheetVisit.current = null;
        state = { afterbounceReviewRow: lastReviewRow.current };
      } else if (item && browsing && cue) {
        const visitId = crypto.randomUUID();
        sheetVisit.current = { id: visitId, preview: sheetPlayback.current?.getSnapshot() ?? null };
        window.history.replaceState({ ...window.history.state, afterbounceSheetVisit: visitId }, "");
        state = { afterbounceSheetOrigin: { folder, view, trackId: item, noteId: cue, visitId } };
      } else if (item && previous?.trackId === item && previous.folder === folder && previous.view === view) {
        state = { afterbounceSheetOrigin: previous };
      } else {
        sheetVisit.current = null;
      }
      window.history[replace ? "replaceState" : "pushState"](state, "", url);
    }
    if (item) setSheetOrigin(window.history.state?.afterbounceSheetOrigin || null);
    activeLocation.current = url.href;
  }
  const finishGalleryReturn = useCallback((missing) => {
    const url = new URL(window.location.href);
    url.searchParams.delete("returnRecipe");
    const state = { ...window.history.state };
    delete state.afterbounceResumeGallery;
    if (missing) {
      delete state.afterbounceGalleryOrigin;
      setToast("This saved visualizer is no longer available on this mix.");
      if (version?.id && version.id !== versionId) {
        url.searchParams.set("mix", version.id);
        setVersionId(version.id);
      }
    }
    window.history.replaceState(state, "", url);
    activeLocation.current = url.href;
    setGalleryReturn(null);
  }, [version?.id, versionId]);
  function projectSleeve(p) {
    const first = tracks.findLast((t) => p.track_ids.includes(t.id));
    return first ? <Cover track={first} small /> : <FolderIcon size={25} />;
  }
  useLayoutEffect(() => {
    if (loading || modal || !focusDestination.current) return;
    const request = focusDestination.current;
    const initialFocus = document.activeElement;
    const frame = requestAnimationFrame(() => {
      if (focusDestination.current !== request) return;
      // A listener can already be typing or tabbing in the newly opened view.
      if (document.activeElement !== initialFocus && document.activeElement !== document.body) {
        focusDestination.current = null;
        if (browsing) setSheetOrigin(null);
        return;
      }
      const { row, queueRow, cue, studioNote, handoff, approval } = request;
      const cueButton = cue && document.getElementById("note-cue-" + cue);
      const panelNote = sampleRole === "producer" ? cue : studioNote;
      const returnedPanel = panelNote && panelNote === reviewCue?.id && selectedNotePanel.current;
      if (panelNote && panelNote === reviewCue?.id && activeNoteId !== panelNote) return;
      // Resolved feedback becomes visible on the render that opens its history.
      if (cue && cue === reviewCue?.id && !cueButton) return;
      const destination = browsing && !shared
        ? (sheetOrigin && document.getElementById("sheet-note-" + sheetOrigin.noteId)) ||
          (filter === "review" && queueRow && (document.getElementById("review-row-" + queueRow) ||
            document.querySelector(".review-row"))) ||
          (row && document.getElementById("library-row-" + row)) ||
          collectionHeading.current
        : (approval && document.getElementById("approved-mix-status")) ||
          (handoff && document.getElementById("open-source-feedback")) ||
          returnedPanel || cueButton || mixHeading.current;
      if (destination) {
        destination.focus();
        focusDestination.current = null;
        if (browsing) setSheetOrigin(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [browsing, shared, projectId, selected, version?.id, reviewCue?.id, reviewNoteId, activeNoteId, showResolved, loading, modal, filter, sheetOrigin]);
  function adjustView(changes) {
    const next = { ...options, ...changes };
    setOptions(next);
    rememberLibraryView(owner, projectId, filter, next);
  }
  function openCollection(folder = "", view = "all", nextOptions) {
    if (note && !window.confirm("Discard the unsent note and leave this mix?"))
      return false;
    const sameParent = !browsing && folder === projectId && view === filter;
    if (!sameParent || nextOptions) setSheetOrigin(null);
    focusDestination.current = {
      queueRow: sameParent && view === "review" ? lastReviewRow.current : null,
      row: sameParent ? selected : null,
    };
    setBrowsing(true);
    setProjectId(folder);
    setFilter(view);
    setSelected(null);
    setVersionId(null);
    setReviewNoteId(null);
    setFromMixId(null);
    const restored = nextOptions || (sameParent ? options : folder ? readLibraryView(owner, folder, view) : defaultView);
    setOptions(restored);
    rememberLibraryView(owner, folder, view, restored);
    setNote("");
    setError("");
    setPlaying(false);
    writeLocation(folder, view, null, null);
    return true;
  }
  function returnToSheetNote() {
    const visit = sheetVisit.current;
    if (!openCollection(projectId, filter) || !visit || sheetOrigin?.visitId !== visit.id) return;
    sheetVisit.current = visit;
    window.history.replaceState({ ...window.history.state, afterbounceSheetVisit: visit.id }, "");
    restoreNoteAudition(visit);
  }
  function followFiledTrack(folder) {
    if (folder !== projectId) setOptions(readLibraryView(owner, folder, filter));
    setProjectId(folder);
    writeLocation(folder, filter, track.id, version.id, true);
    setModal(null);
  }
  function studioLink(id, params) {
    const query = new URLSearchParams(params);
    if (projectId) query.set("project", projectId);
    if (filter !== "all") query.set("view", filter);
    return studioPath + id + "?" + query;
  }
  function startImport(files = []) {
    if (sample) return;
    setInitialFiles(files);
    setModal("upload");
  }
  function revealUpload(saved, uploadedMixId, batch, savedCount) {
    if (modal !== "revision" && projectId)
      setProjects((folders) =>
        folders.map((p) =>
          p.id === projectId && !p.track_ids.includes(saved.id)
            ? { ...p, track_ids: [...p.track_ids, saved.id] }
            : p,
        ),
      );
    if (batch) {
      // Keep the collection and its order visible. Restore focus after the queue closes.
      if (browsing && !savedCount) focusDestination.current = { row: saved.id };
      return;
    }
    focusDestination.current = {};
    setReviewNoteId(null);
    setFromMixId(null);
    setBrowsing(false);
    setSelected(saved.id);
    setVersionId(uploadedMixId);
    writeLocation(
      projectId,
      filter,
      saved.id,
      uploadedMixId,
      !browsing,
    );
  }
  function choose(t, id, atPosition = null, cue = null, fromMix = null) {
    const nextVersion = id || t.current_version_id;
    if (track?.id === t.id && version?.id === nextVersion && !cue) {
      if (shared) {
        setLinkTarget(null);
        linkedSeekHandled.current = true;
      }
      return;
    }
    if (hasDraft && !window.confirm("Discard the unsent note and switch mixes?"))
      return;
    if (shared) {
      setLinkTarget(null);
      linkedSeekHandled.current = true;
    }
    if (browsing || cue) focusDestination.current = { cue };
    if (browsing && !shared) lastReviewRow.current = filter === "review" ? cue : null;
    setReviewNoteId(cue);
    setFromMixId(fromMix);
    compareResume.current = atPosition;
    setComparisonId(atPosition ? version.id : null);
    setBrowsing(false);
    writeLocation(projectId, filter, t.id, nextVersion, !browsing, cue, fromMix);
    setSelected(t.id);
    setVersionId(nextVersion);
    setError("");
    return true;
  }
  const otherMixes = track?.versions.filter((v) => v.id !== version?.id) || [];
  const latestOtherMix = otherMixes.find(mix => mix.id === track.current_version_id);
  const compareTarget =
    otherMixes.find((v) => v.id === comparisonId) ||
    latestOtherMix ||
    otherMixes[0];
  function openComparison(event, note = null) {
    const element = audio.current;
    const target = note ? linkedComparisonTarget(note, returnMix, latestOtherMix) : compareTarget;
    if (!element || !target) return;
    const entryTime = readPlayhead();
    element.pause();
    // Pin the review clock as its output buffer drains after pausing.
    if (element.readyState >= 1) element.currentTime = entryTime;
    setComparisonEntry({ sourceId: version.id, targetId: target.id, note, returnTime: entryTime });
    event.currentTarget.focus();
    setModal("compare");
  }
  function closeComparison() {
    const element = audio.current;
    if (element && version?.id === comparisonEntry.sourceId) {
      if (Math.abs(element.currentTime - comparisonEntry.returnTime) > .000001)
        element.currentTime = comparisonEntry.returnTime;
      setTime(comparisonEntry.returnTime);
    }
    setModal(null);
    setComparisonEntry(null);
  }
  function compareMix() {
    if (!compareTarget || !audio.current) return;
    // A second swap can happen before the incoming audio has loaded.
    const pending =
      compareResume.current?.id === version.id ? compareResume.current : null;
    choose(track, compareTarget.id, {
      id: compareTarget.id,
      time: pending?.time ?? audio.current.currentTime,
      playing: pending?.playing ?? !audio.current.paused,
    });
  }
  function restoreComparison(event) {
    if (!linkedSeekHandled.current && linkTarget?.mix === version.id && linkTarget.at !== null && !linkMessage) {
      linkedSeekHandled.current = true;
      const el = event.currentTarget;
      if (Number.isFinite(el.duration) && linkTarget.at >= el.duration) {
        setLinkTarget({ ...linkTarget, at: null, message: "The linked timestamp is outside this mix. The mix is open from the start." });
        return;
      }
      el.currentTime = linkTarget.at;
      setTime(el.currentTime);
      return;
    }
    const resume = compareResume.current;
    if (!resume || resume.id !== version.id) {
      const place = returnedPosition.current;
      const position = place?.mix === version.id && place.time !== null ? place.time : reviewCue?.time;
      if (position != null) {
        const el = event.currentTarget;
        el.currentTime = Math.min(position, version.duration, Number.isFinite(el.duration) ? el.duration : version.duration);
        setTime(el.currentTime);
      }
      return;
    }
    compareResume.current = null;
    const el = event.currentTarget;
    if (reviewMix) el.volume = volume * reviewMix.trim;
    const end = Math.min(
      version.duration,
      Number.isFinite(el.duration) ? el.duration : version.duration,
    );
    el.currentTime = Math.min(resume.time, end);
    setTime(el.currentTime);
    if (resume.playing && el.currentTime < end) {
      el.play().catch(() => {
        if (audio.current === el)
          setToast("Mix switched. Press Play to resume.");
      });
    }
  }
  async function action(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function openSharing(event) {
    event.currentTarget.focus();
    setModal(guest ? "guest-share" : "share");
  }
  async function saveTrackSharing(changes, access) {
    const id = track.id;
    const saved = access
      ? await api("tracks/" + id + "/share", "POST", changes)
      : await api("tracks/" + id, "PATCH", changes);
    ++loadSequence.current;
    const fields = access ? { share_token: saved.share_token }
      : Object.fromEntries(Object.keys(changes).map(key => [key, saved[key]]));
    setTracks(current => current.map(item => item.id === id ? { ...item, ...fields } : item));
  }
  function seek(t) {
    if (shared && linkTarget) {
      linkedSeekHandled.current = true;
      setLinkTarget(null);
    }
    if (audio.current) {
      audio.current.currentTime = t;
      setTime(t);
    }
  }
  function readPlayhead() {
    const el = audio.current;
    const pending = compareResume.current;
    const seconds = sampleRole && pending?.id === version.id ? pending.time :
      el?.readyState >= 1 ? el.currentTime : time;
    return Math.max(0, Math.min(seconds, version.duration));
  }
  function beginTimedNote() {
    setWholeVersion(false);
    setNoteTime(readPlayhead());
    document.getElementById(author.trim() ? "note-body" : "note-author")?.focus();
  }
  function rememberCue(id) {
    if (!returnMix && (shared || (filter !== "review" && !reviewNoteId))) {
      if (studioReturnId) writeLocation(projectId, filter, track.id, version.id, true);
      return;
    }
    setReviewNoteId(id);
    writeLocation(projectId, filter, track.id, version.id, true, id, returnMix?.id);
  }
  function selectNote(comment, trigger) {
    noteTrigger.current = { id: comment.id, element: trigger };
    rememberCue(comment.resolved && comment.id !== returnMix?.addressed_comment_id ? null : comment.id);
    setActiveNoteId(comment.id);
    const el = audio.current;
    if (!el) return;
    // A play request at the final sample restarts the recording in WebKit.
    const end = Number.isFinite(el.duration) ? Math.min(el.duration, version.duration) : version.duration;
    if (comment.time >= end - 0.001) {
      el.pause();
      seek(end);
      return;
    }
    seek(comment.time);
    if (el.paused) startPlayback(el);
  }
  const activeNote = version?.comments.find((c) => c.id === activeNoteId);
  const noteTarget = linkedComparisonTarget(activeNote, returnMix, latestOtherMix);
  const compareNoteAction = !sampleRole && !shared && activeNote && noteTarget && (
    <button type="button" className="cue-compare" onClick={event => openComparison(event, activeNote)}>
      {noteTarget.id === track.current_version_id ? "Compare this note with latest" : "Compare this note with " + feedbackMixLabel(track.versions, noteTarget)}
    </button>
  );

  function closeSelectedNote(event) {
    const origin = noteTrigger.current;
    const selectedMarker = event.currentTarget.closest(".player")?.querySelector('.timeline-marker[aria-current="true"]');
    const target = origin?.id === activeNoteId && origin.element?.isConnected ? origin.element : selectedMarker;
    (target || document.getElementById("note-cue-" + activeNoteId))?.focus();
    setActiveNoteId(null);
    rememberCue(null);
  }

  function togglePlay() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) startPlayback(el);
    else el.pause();
  }
  function audioUrl(v, download = false) {
    if (reviewMix) return reviewMix.url;
    if (guest) return guestSource?.url;
    return (
      "/api/audio/" +
      v.id +
      "?" +
      (shared ? "share=" + encodeURIComponent(shareToken) + "&" : "") +
      (download ? "download=1" : "")
    );
  }
  async function saveReply(fields) {
    const path = shareToken ? "shared/" + shareToken : "versions/" + fields.version_id;
    const saved = await api(path + "/comments", "POST", fields);
    broadcastNote();
    // The mutation has succeeded. A failed read already sets syncError and
    // the next poll will retry it, so do not send the same reply again.
    await refresh().catch(() => {});
    return saved;
  }
  async function postNote(e) {
    e.preventDefault();
    if (!canComment || posting || !note.trim()) return;
    const id = version.id,
      capturedTime = wholeVersion ? 0 : noteTime ?? readPlayhead(),
      body = note;
    const submitter = e.nativeEvent.submitter;
    const hadFocus = submitter && document.activeElement === submitter;
    setPosting(true);
    setError("");
    try {
      const saved = await api(
        shareToken
          ? "shared/" + shareToken + "/comments"
          : "versions/" + id + "/comments",
        "POST",
        { version_id: id, author, body: (wholeVersion ? wholeMark : "")+body, time: capturedTime },
      );
      broadcastNote();
      if (
        noteScope.current.versionId === id &&
        noteScope.current.body === body
      ) {
        if ((hadFocus || sampleListener) && saved?.id && (document.activeElement === submitter || document.activeElement === document.body))
          noteFocus.current = { mix: id, note: saved.id, trigger: submitter, posted: true };
        setNote("");
        setNoteTime(null);
        setWholeVersion(false);
        if (sampleListener) {
          audio.current?.pause();
          seek(saved.time);
          setActiveNoteId(saved.id);
        }
      }
      await refresh();
      if (!sampleListener) setToast("Note saved to " + version.label + ".");
    } catch (e) {
      setError(e.message);
    } finally {
      setPosting(false);
    }
  }
  const filtered = useMemo(() => {
    if (filter === "review") return [];
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = projectTracks.filter((t) => {
      const mix = t.versions.find((v) => v.id === t.current_version_id);
      if (filter === "shared" && !t.share_token) return false;
      const tags = t.tags.split(",").map((tag) => tag.trim().toLowerCase());
      if (tagFilter && !tags.includes(tagFilter.toLowerCase())) return false;
      const metadata = [
        t.title,
        ...tags,
        mix?.bpm,
        mix?.bpm && "BPM",
        mix?.musical_key,
      ]
        .join(" ")
        .toLowerCase();
      return words.every((word) => metadata.includes(word));
    });
    if (sort === "title")
      rows.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { numeric: true }),
      );
    if (sort === "tempo") {
      const tempo = (t) =>
        t.versions.find((v) => v.id === t.current_version_id)?.bpm || Infinity;
      rows.sort(
        (a, b) => tempo(a) - tempo(b) || a.title.localeCompare(b.title),
      );
    }
    return rows;
  }, [projectTracks, filter, query, sort, tagFilter]);
  const counts = useMemo(
    () => ({
      all: tracks.length,
      shared: tracks.filter((t) => t.share_token).length,
      review: tracks.filter((t) => t.versions.some((v) =>
        v.comments.some((c) => !c.resolved),
      )).length,
    }),
    [tracks],
  );
  const mixCount = projectTracks.reduce((n, t) => n + t.versions.length, 0);
  const visibleNotes = (version?.comments || []).filter(
    (c) => showResolved || !c.resolved || replyEditor.current?.root === c.id,
  );
  const backToSheet = !shared && !browsing && sheetOrigin && (
    <button type="button" className="feedback-link" onClick={returnToSheetNote}>
      Back to track {trackLayout}
    </button>
  );
  const reviewing = filter === "review";
  const reviewEntries = useMemo(
    () => reviewing && browsing ? reviewQueue(projectTracks, options) : [],
    [reviewing, browsing, projectTracks, options],
  );
  const listCount = reviewing ? reviewEntries.length : filtered.length;
  const otherOpenNotes = useMemo(() => {
    if (shared || !track || visibleNotes.length) return [];
    return reviewQueue([track]).filter((entry) => entry.mix.id !== version?.id);
  }, [shared, track, visibleNotes.length, version?.id]);
  function openReviewNote({ track: sourceTrack, mix, note: cue }) {
    choose(sourceTrack, mix.id, null, cue.id);
  }
  function writeNoteResolution(id, resolved) {
    return api("comments/" + id, "PATCH", { resolved }).then(saved=>{broadcastNote();return saved});
  }
  async function setSheetNoteResolved({ track: sourceTrack, mix, note: cue }, resolved) {
    await writeNoteResolution(cue.id, resolved);
    // A poll started before the write can still return the old open-note count.
    ++loadSequence.current;
    setTracks(current => current.map(item => {
      if (item.id !== sourceTrack.id) return item;
      const versions = item.versions.map(source => {
        if (source.id !== mix.id) return source;
        const comments = source.comments.map(comment =>
          comment.id === cue.id ? { ...comment, resolved } : comment);
        return { ...source, comments };
      });
      return { ...item, versions };
    }));
  }
  async function changeResolution(comment) {
    const sourceMix = version.id;
    const trigger = document.activeElement;
    await action(async () => {
      await writeNoteResolution(comment.id, !comment.resolved);
      if (noteScope.current?.versionId !== sourceMix || comment.resolved) return;
      if (noteScope.current.cueId === comment.id) rememberCue(null);
      setActiveNoteId((current) => current === comment.id ? null : current);
      if (!showResolved && (document.activeElement === trigger || document.activeElement === document.body))
        noteFocus.current = { mix: sourceMix, note: comment.id, trigger };
    });
  }
  useEffect(() => {
    const target = noteFocus.current;
    if (!target) return;
    if (version?.id !== target.mix) {
      noteFocus.current = null;
      return;
    }
    const index = version.comments.findIndex((c) => c.id === target.note && (target.posted || c.resolved));
    if (index < 0) return;
    noteFocus.current = null;
    if (document.activeElement !== target.trigger && document.activeElement !== document.body) return;
    if (target.posted) {
      if (sampleListener) selectedNotePanel.current?.focus();
      else document.getElementById("note-cue-" + target.note)?.focus();
      return;
    }
    const remaining = version.comments.slice(index + 1).find((c) => !c.resolved) ||
      version.comments.find((c) => !c.resolved);
    const destination = (remaining && document.getElementById("note-cue-" + remaining.id)) ||
      document.getElementById("review-next-note") || document.getElementById("conversation-title");
    destination?.focus();
  }, [version]);

  const transportControls = version && (
    <div className="transport">
      <button
        className="play-button"
        aria-label={playing ? "Pause" : "Play"}
        onClick={togglePlay}
      >
        <Icon name={playing ? "pause" : "play"} size={20} />
        {sampleRole && <span>{playing ? "Pause" : "Play"}</span>}
      </button>
      <span className="time">
        {sampleRole ? preciseTime(time) : formatTime(time)}{" "}
        <span>/ {formatTime(version.duration)}</span>
      </span>
      {canComment && <button
        className="button note-at-time"
        onClick={beginTimedNote}
      >
        <Icon name="chat" size={16} />
        {sampleRole ? "Pin note at " + preciseTime(time) : "Note at " + formatTime(time)}
      </button>}
      <label className="volume">
        <Icon name="volume" size={16} />
        <input
          aria-label="Volume"
          type="range"
          min="0"
          max="1"
          step=".05"
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
        />
      </label>
    </div>
  );
  const identity = {
    photo,
    name: displayName,
    guest,
    canSignIn,
    onClearGuest: async () => {
      if (
        !guest ||
        !window.confirm(
          "Clear this guest workspace? Your guest tracks, revisions, notes, projects, visualizers and profile draft will be deleted from this browser.",
        )
      )
        return;
      try {
        await api("library", "DELETE");
        clearLibraryViews(owner);
        audio.current?.pause();
        leavingNotes.current = true;
        window.location.replace("/try");
      } catch (err) {
        setError(err.message);
      }
    },
    account: hosted ? account : null,
    onNavigate: guardLeave,
    onPreferences: leaveForPreferences,
    guideHref: onboardingPath(workspaceReturnHref(owner, {
      project: projectId, view: filter, track: track?.id, mix: version?.id,
      note: reviewNoteId, fromMix: fromMixId,
    }), true),
    allowSignOut: () =>
      !note || window.confirm("Sign out and discard your unsent note?"),
    onSignedOut: () => {
      clearLibraryViews(owner);
      leavingNotes.current = true;
    },
  };
  return (
    <div className={shareToken ? "shell shared-shell listening-room" : shared || sampleRole ? "shell shared-shell" : "shell producer-shell"} data-review={sampleRole}>
      {!shared && !sampleRole && (
        <aside className="sidebar">
          <a className="brand" href={sample ? "/welcome" : guest ? "/try" : "/"} onClick={guardLeave}>
            <span className="brand-mark">
              <i />
              <i />
              <i />
              <i />
            </span>
            afterbounce<span className="brand-dot">.</span>
          </a>
          <div className="workspace-label">COLLECTION</div>
          <nav aria-label="Library views">
            {Object.entries(collectionLabels)
              .filter(([key]) => !guest || key !== "shared")
              .map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={!projectId && filter === key}
                  title={label}
                  className={
                    "nav-item" + (!projectId && filter === key ? " active" : "")
                  }
                  onClick={() => openCollection("", key)}
                >
                  <Icon
                    name={
                      key === "review"
                        ? "chat"
                        : key === "shared"
                          ? "link"
                          : "library"
                    }
                  />
                  {label}
                  <span>{counts[key]}</span>
                </button>
              ))}
          </nav>
          <section className="project-nav" aria-label="Project navigation">
            <header>
              Projects
              {!sample && <button
                title="New project"
                aria-label="New project"
                onClick={() => setModal("new-project")}
              >
                +
              </button>}
            </header>
            {projects.map((p) => (
              <button
                key={p.id}
                className={"nav-item" + (projectId === p.id ? " active" : "")}
                onClick={() => openCollection(p.id)}
                aria-pressed={projectId === p.id}
              >
                <FolderIcon />
                <b>{p.name}</b>
              </button>
            ))}
          </section>
        </aside>
      )}
      {!shared && !sample && <AccountMenu {...identity} />}
      <main>
        <header className="topbar">
          {shared || sampleRole ? (
            <a className="brand" href="/" onClick={guardLeave}>
              afterbounce<span className="brand-dot">.</span>
            </a>
          ) : (
            <nav className="breadcrumb" data-copyable={guestCopyHref ? true : undefined} aria-label="Breadcrumb">
              <button onClick={() => openCollection()}>
                {sample ? "Demo library" : guest ? "Guest library" : "Library"}
              </button>
              {!browsing && !currentProject && filter !== "all" && (
                <>
                  <span>/</span>
                  <button
                    className="crumb-project"
                    onClick={() => openCollection("", filter)}
                  >
                    {collectionLabels[filter]}
                  </button>
                </>
              )}
              {currentProject && (
                <>
                  <span>/</span>
                  <button
                    className="crumb-project"
                    onClick={() => openCollection(projectId)}
                  >
                    {currentProject.name}
                  </button>
                </>
              )}
              <span>/</span>
              <strong>
                {track?.title ||
                  (currentProject ? "Tracks" : collectionLabels[filter])}
              </strong>
              {browsing && (
                <label className="collection-switcher">
                  <select
                    aria-label="Browse library or project"
                    value={projectId || filter}
                    onChange={(e) =>
                      Object.hasOwn(collectionLabels, e.target.value)
                        ? openCollection("", e.target.value)
                        : openCollection(e.target.value)
                    }
                  >
                    {Object.entries(collectionLabels)
                      .filter(([key]) => !guest || key !== "shared")
                      .map(([key, name]) => (
                        <option key={key} value={key}>
                          {name}
                        </option>
                      ))}
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
                    <path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </label>
              )}
            </nav>
          )}
          <div className="topbar-right">
            {guest && canSignIn && (
              <a className="guest-login" href={guestCopyHref || "/login"} onClick={guardLeave}>
                {guestCopyHref ? "Save track to account" : "Sign in"}
              </a>
            )}
            {sampleRole ? <strong>{sampleListener ? "Listener" : "Producer"} view</strong> :
              shared && <span>{hosted ? "Shared track" : "Local track"}</span>}
          </div>
        </header>
        {sample && !sampleRole && (
          <div className="sample-workspace-banner">
            <strong>Demo workspace</strong>
            <span>Sample mixes. Your notes and approvals stay in this browser.</span>
          </div>
        )}
        {!track && (
          <div className={shared ? "page-heading" : "page-heading collection-page-heading"}>
            <div className="collection-heading">
              {currentProject && (
                <span className="project-jacket large" aria-hidden="true">
                  {projectSleeve(currentProject)}
                </span>
              )}
              <div>
                <h1 ref={collectionHeading} tabIndex={-1}>
                  {shared
                    ? "Shared track"
                    : currentProject?.name ||
                      (filter === "all"
                        ? sample ? "Demo library" : "Your library"
                        : collectionLabels[filter])}
                </h1>
                {!shared && !loading && (
                  <p>
                    {filter === "all" ? projectTracks.length : counts[filter]}{" "}
                    {(filter === "all"
                      ? projectTracks.length
                      : counts[filter]) === 1
                      ? "track"
                      : "tracks"}
                    {filter === "all" &&
                      ` · ${mixCount} ${mixCount === 1 ? "mix" : "mixes"}`}
                  </p>
                )}
              </div>
            </div>
            {!shared && !sample && (
              <div className="project-heading-actions">
                {filter === "shared" && !guest && (
                  <a className="button secondary" href="/settings/links" onClick={leaveForPreferences}>
                    Manage all links
                  </a>
                )}
                <button
                  className="button primary"
                  onClick={() => startImport()}
                >
                  <Icon name="plus" />
                  Add tracks
                </button>
                {currentProject && browsing && !guest && (
                  <button type="button" className="button secondary" onClick={() => setModal("project-link")}>
                    <Icon name="link" />
                    Share project
                  </button>
                )}
                {currentProject && browsing && filter === "all" && currentProject.track_ids.length >= 2 && (
                  <button type="button" className="button secondary" onClick={() => setModal("arrange")}>
                    Arrange tracks
                  </button>
                )}
                {currentProject ? (
                  <button className="text-action" onClick={() => setModal("rename-project")}>
                    Rename project
                  </button>
                ) : !loading && browsing && filter === "all" && projects.length === 0 && (
                  <button className="text-action" onClick={() => setModal("new-project")}>
                    + New project
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {!loading && !shared && browsing && !projectId && filter === "all" && projects.length > 0 && (
          <ProjectShelf
            renderSleeve={projectSleeve}
            projects={projects}
            onOpen={openCollection}
            onNew={sample ? undefined : () => setModal("new-project")}
          />
        )}
        {(error || syncError) && (
          <div role="alert" className="alert">
            {error || syncError}
            <button
              aria-label="Dismiss error"
              className="icon-button"
              onClick={() => {
                setError("");
                setSyncError("");
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        {loading ? (
          <div className="skeleton" aria-label="Loading library">
            <div />
            <div />
            <div />
          </div>
        ) : sampleRole && !track ? (
          <div className="empty">
            <h2>Sample project unavailable</h2>
            <p>Allow browser storage and reload to reopen the demo.</p>
          </div>
        ) : !track && (shared || !browsing) ? (
          <div className="empty">
            <h2>
              {shared ? "Listening link unavailable" : "Track unavailable"}
            </h2>
            {shared ? (
              <p>Ask the producer for a current listening link.</p>
            ) : (
              <button className="text-action" onClick={() => openCollection()}>
                Return to library
              </button>
            )}
          </div>
        ) : browsing && projectId && !currentProject ? (
          <div className="empty">
            <h2>Project unavailable</h2>
            <button className="text-action" onClick={() => openCollection()}>
              Return to library
            </button>
          </div>
        ) : sample && browsing && !projectTracks.length && filter === "all" ? (
          <div className="empty"><h2>Sample project unavailable</h2><p>Check browser storage and reload to try again.</p></div>
        ) : browsing && !shared && !projectTracks.length && filter === "all" ? (
          <ImportSurface
            guest={guest}
            project={currentProject}
            onImport={startImport}
            hasTracks={!!currentProject && !!tracks.length}
            onExisting={() => setModal("add-existing")}
          />
        ) : (
          <div
            className={
              "workspace-grid " +
              (shared ? "" : browsing ? "library-index" : "mix-room")
            }
          >
            {!shared && browsing && (
              <section
                className={
                  "track-panel" + (ledgerDrop.over ? " drag-active" : "")
                }
                aria-label="Track library"
                {...(!sample ? ledgerDrop.handlers : {})}
              >
                <div className="ledger-toolbar">
                  <div className="ledger-heading">
                    {reviewing ? <h2>Open notes</h2> : (
                      <>
                        <h2 className="review-sr-only">Tracks</h2>
                        <TrackLayoutPicker layout={trackLayout} onChange={(layout) => {
                          setTrackLayout(layout);
                          rememberTrackLayout(owner, layout);
                        }} />
                      </>
                    )}
                    {(reviewing || query || tagFilter) && (
                      <span role="status">
                        {listCount} {reviewing
                          ? listCount === 1 ? "open note" : "open notes"
                          : listCount === 1 ? "track" : "tracks"}
                      </span>
                    )}
                  </div>
                  <div className="search">
                    <Icon name="search" size={18} />
                    <input
                      ref={librarySearch}
                      aria-label={reviewing ? "Search open notes" : "Search library"}
                      placeholder={reviewing ? "Find a note, mix, or track…" : "Search tracks, tags, BPM…"}
                      value={query}
                      onChange={(e) => adjustView({ query: e.target.value })}
                    />
                    {query && (
                      <button
                        className="icon-button"
                        aria-label="Clear search"
                        onClick={() => {
                          adjustView({ query: "" });
                          librarySearch.current?.focus();
                        }}
                      >
                        <Icon name="close" size={15} />
                      </button>
                    )}
                  </div>
                  <label className="ledger-sort">
                    <span>Sort</span>
                    <select
                      aria-label={reviewing ? "Sort open notes" : "Sort tracks"}
                      value={sort}
                      onChange={(event) => adjustView({ sort: event.target.value })}
                    >
                      {currentProject && filter === "all" && <option value="project">Listening order</option>}
                      <option value="recent">{reviewing ? "Recent tracks" : "Newest first"}</option>
                      <option value="title">Title A–Z</option>
                      <option value="tempo">Tempo ↑</option>
                    </select>
                  </label>
                </div>
                {tagFilter && (
                  <button
                    className="clear-tag ledger-tag"
                    onClick={() => {
                      adjustView({ tagFilter: "" });
                      librarySearch.current?.focus();
                    }}
                    aria-label={"Remove tag filter " + tagFilter}
                  >
                    #{tagFilter} ×
                  </button>
                )}
                {reviewing ? (
                  <ReviewQueueRows entries={reviewEntries} onOpen={openReviewNote} />
                ) : (
                  <ProducerTrackSheet
                    layout={trackLayout}
                    playbackRef={sheetPlayback}
                    restoredPreview={restoredPreview}
                    tracks={filtered}
                    guest={guest}
                    projects={projectId ? [] : projects}
                    onOpenMix={choose}
                    onOpenNote={openReviewNote}
                    onSetNoteResolved={setSheetNoteResolved}
                    returnNoteId={sheetOrigin?.noteId}
                    renderCover={(t) => <Cover track={t} small />}
                  />
                )}
                {!listCount && (
                  <p className="no-results">
                    {filter === "review" && !query && !tagFilter
                      ? "No outstanding notes."
                      : reviewing ? "No matching notes." : "No matching tracks."}
                    <button
                      onClick={() => {
                        if (query || tagFilter) {
                          adjustView({ query: "", tagFilter: "" });
                          librarySearch.current?.focus();
                        } else openCollection();
                      }}
                    >
                      {query || tagFilter ? (reviewing ? "Show all open notes" : "Clear filters") : "Show all tracks"}
                    </button>
                  </p>
                )}
                {!sample && (!reviewing || ledgerDrop.over) && (
                  <span className="ledger-drop-hint" role="status">
                    <Icon name="upload" size={14} />
                    {ledgerDrop.over ? "Release to review audio" : "Drop audio here to add tracks"}
                  </span>
                )}
              </section>
            )}
            {(shared || !browsing) && track && (
              <section className="detail" aria-label="Selected track">
                <TrackPlayback linked={!!shareToken}>
                <div className="track-intro">
                  <Cover track={track} />
                  <div className="track-title">
                    <div className="eyebrow">{shared ? "Shared track" : "Producer workspace"} <span aria-hidden="true">/</span> Mix {track.versions.length - track.versions.indexOf(version)}</div>
                    {!shared && !sample && (
                      <button
                        className="track-folder"
                        onClick={() => setModal("file-track")}
                      >
                        <FolderIcon size={14} />
                        {filedUnder?.name || "Move to project"}
                      </button>
                    )}
                    {shared ? (
                      <h1>{track.title}</h1>
                    ) : (
                      <h1 ref={mixHeading} tabIndex={-1}>
                        {track.title}
                      </h1>
                    )}
                    <div className="metadata">
                      {version?.bpm && <span>{version.bpm} BPM</span>}
                      {version?.musical_key && (
                        <span>{version.musical_key}</span>
                      )}
                      <span>{formatTime(version?.duration)}</span>
                    </div>
                    <div className="tags">
                      {track.tags
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean)
                        .map((t) =>
                          shared ? (
                            <span key={t}>{t}</span>
                          ) : (
                            <button
                              key={t}
                              aria-label={"Filter library by tag " + t}
                              aria-pressed={tagFilter === t}
                              onClick={() => {
                                openCollection(projectId, filter, {
                                  ...options,
                                  query: "",
                                  tagFilter: t,
                                });
                              }}
                            >
                              #{t}
                            </button>
                          ),
                        )}
                    </div>
                  </div>
                  {!shared && !sample && (
                    <button type="button" className="track-tools-trigger" aria-haspopup="dialog"
                      onClick={() => setModal("track-tools")}><span aria-hidden="true">•••</span> Track tools</button>
                  )}
                </div>
                <div className="track-actions">
                  {sampleRole ? (
                    <p className="review-step">
                      {sampleListener ? activeNote ? "Note saved in this browser. Open it in the producer view." :
                        "Press Play, then switch mixes. Pin a note where you hear a change." :
                        activeNote ? "Play the passage to hear what the listener marked." :
                          (version?.comments.length ? "Choose a timestamp to replay the passage." :
                            "This mix has no notes. Switch back to review the other recording.")}
                    </p>
                  ) : sample ? (
                    <button className="button secondary" aria-haspopup="dialog" onClick={() => setModal("brief")}>Revision brief</button>
                  ) : !shared ? (
                    <>
                      <button
                        className="button primary share-button"
                        disabled={busy}
                        onClick={openSharing}
                      >
                        <Icon name="link" size={17} />
                        Share track
                      </button>
                      <button
                        className="button secondary"
                        onClick={() => setModal("revision")}
                      >
                        <Icon name="upload" size={17} />
                        Upload revision
                      </button>
                      <button className="button secondary" aria-haspopup="dialog" onClick={() => setModal("brief")}>Revision brief</button>
                      <a
                        className="button quiet"
                        href={studioLink(version.id, {
                          start: time.toFixed(2),
                        })}
                        onClick={guardLeave}
                      >
                        Make visualizer
                      </a>
                    </>
                  ) : (
                    <span className="review-hint">
                      {!canComment ? "Listen-only link" : hosted ? "Play a version and leave a note at any moment." : "Local link · opens on this Mac"}
                    </span>
                  )}
                  {shared && track.downloads && (
                    <a
                      className="button quiet download-button"
                      href={audioUrl(version, true)}
                      download={guest ? version.filename : undefined}
                    >
                      <Icon name="download" size={17} />
                      Download {version.label}
                    </a>
                  )}
                </div>
                {version && (
                  <>
                    {linkMessage && <p className="version-banner" role="status">{linkMessage}</p>}
                    <MixSequence track={track} version={version} shared={shared} review={!!sampleRole}
                      onChoose={id => sampleRole && id !== version.id ? compareMix() : choose(track, id)} />
                    <div className="player">
                      {(shared || sampleRole) && transportControls}
                      <div className="mix-display">
                        <div className="player-header">
                          <span>
                            <span className="status-dot" />
                            {activeMixLabel}
                          </span>
                          <span>
                            {sampleRole ? (playing ? "PLAYING" : "PAUSED") : version.id === track.current_version_id
                              ? "CURRENT MIX"
                              : "EARLIER MIX"}
                          </span>
                        </div>
                        <audio
                          key={"audio-" + version.id}
                          ref={attachAudio}
                          crossOrigin="anonymous"
                          src={audioUrl(version)}
                          preload="metadata"
                          onLoadedMetadata={restoreComparison}
                          onTimeUpdate={(e) =>
                            setTime(e.currentTarget.currentTime)
                          }
                          onPlay={event => {
                            if (comparing) event.currentTarget.pause();
                            else { setPlaying(true); setPreviewScrub(false); }
                          }}
                          onPause={() => setPlaying(false)}
                          onEnded={() => setPlaying(false)}
                          onError={() =>
                            setError(
                              "This mix could not load. Please reload or select another mix.",
                            )
                          }
                        />
                        <div className="waveform">
                          <svg
                            viewBox="0 0 800 100"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                          >
                            {peaks.map((p, i) => (
                              <rect
                                key={i}
                                x={i * 5}
                                y={50 - Math.max(3, p * 44)}
                                width="3"
                                height={Math.max(6, p * 88)}
                                rx="1.5"
                                fill={
                                  i / 160 <= time / version.duration
                                    ? "var(--wave-played, #b2d8c6)"
                                    : "var(--wave-unplayed, #4a5a52)"
                                }
                              />
                            ))}
                            {(sampleRole || shareToken) && <line x1={800 * time / version.duration} x2={800 * time / version.duration}
                              y1="0" y2="100" stroke="var(--mint)" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
                          </svg>
                          <input
                            type="range"
                            min="0"
                            max={version.duration}
                            step={sampleRole ? ".01" : ".1"}
                            value={Math.min(time, version.duration)}
                            aria-label="Playback position"
                            aria-valuetext={preciseTime(time) + " of " + preciseTime(version.duration)}
                            onChange={(e) => {
                              seek(Number(e.target.value));
                              setPreviewScrub(Boolean(audio.current?.paused));
                            }}
                          />
                        </div>
                        <TimelineComments key={version.id} comments={version.comments.filter(c => !wholeNote(c))} duration={version.duration}
                          browsable playbackTime={playing || previewScrub ? time : null} activeNoteId={activeNoteId} onSelect={selectNote} formatTime={formatNoteTime} />
                      </div>
                      {activeNote && (
                        <section className="cue-readout" aria-label="Selected note" aria-describedby="selected-note-time selected-note-author"
                          tabIndex={-1} ref={selectedNotePanel}>
                          <time id="selected-note-time">{wholeNote(activeNote) ? "Whole track" : formatNoteTime(activeNote.time)}</time>
                          <strong id="selected-note-author">{activeNote.author}{activeNote.resolved ? " · Resolved" : ""}</strong>
                          <button
                            type="button"
                            aria-label="Close selected note"
                            onClick={closeSelectedNote}
                          >
                            <Icon name="close" size={15} />
                          </button>
                          <p tabIndex={0}>{listenerText(activeNote)}</p>
                          {(!activeNote.resolved || !!activeNote.replies?.length) && (
                            <button className="cue-thread-link" type="button" onClick={() => {
                              if (activeNote.resolved) setShowResolved(true);
                              requestAnimationFrame(() => {
                                const row = document.getElementById("comment-" + activeNote.id);
                                if (!row) return;
                                const button = row.querySelector(".reply-link");
                                if (button && !activeNote.replies?.length) button.click();
                                else {
                                  row.querySelector('.reply-count[aria-expanded="false"]')?.click();
                                  (button || row).focus();
                                }
                              });
                            }}>{activeNote.replies?.length ? "View conversation" : (canComment || sampleRole === "producer") ? "Reply to note" : "View note"}</button>
                          )}
                          {sampleRole && <div className="cue-actions">
                            {sampleListener ? (
                              <a className="button primary" onClick={guardLeave}
                                href={sampleProducerPath(version.id, activeNote.id)}>Review this note in the studio ↗</a>
                            ) : (
                              <button className="button primary" onClick={event =>
                                playing ? audio.current?.pause() : selectNote(activeNote, event.currentTarget)}>
                                {playing ? "Pause" : "Play " + version.label + " from " + formatNoteTime(activeNote.time)}
                              </button>
                            )}
                          </div>}
                          {!sampleRole && !shared && (
                            <div className="cue-actions">
                              {compareNoteAction}
                              {!sample && <a className="cue-studio-link" href={studioLink(version.id, { note: activeNote.id })}
                                onClick={guardLeave}>
                                Make visualizer from note <span aria-hidden="true">↗</span>
                              </a>}
                            </div>
                          )}
                        </section>
                      )}
                      {!shared && !sampleRole && transportControls}
                      {version.change_note && (
                        <section className="mix-handoff" aria-label="What changed">
                          <MixSectionHeading>What changed</MixSectionHeading>
                          <p>{version.change_note}</p>
                        </section>
                      )}
                      {addressedFeedback && (
                        <section className="mix-handoff linked-feedback" aria-label="Feedback addressed">
                          <MixSectionHeading>Feedback addressed</MixSectionHeading>
                          <p>{addressedFeedback.comment.body}</p>
                          <span className="feedback-credit">{addressedFeedback.comment.author}</span>
                          <button
                            id="open-source-feedback"
                            type="button"
                            className="feedback-link"
                            onClick={() => choose(track, addressedFeedback.mix.id, null,
                              addressedFeedback.comment.id, version.id)}
                          >
                            Open original note · {feedbackMixLabel(track.versions, addressedFeedback.mix)} at {formatNoteTime(addressedFeedback.comment.time)}
                          </button>
                        </section>
                      )}
                    </div>
                    {!sampleRole && !shared && compareTarget && (
                      <div className="mix-compare audition-entry">
                        <span>Compare at {preciseTime(time)}</span>
                        <button type="button" className="button secondary" onClick={openComparison}>
                          Compare mixes
                        </button>
                      </div>
                    )}
                    {!sampleRole && shared && compareTarget && (
                      <div className="mix-compare">
                        <span>Compare at {formatTime(time)}</span>
                        {otherMixes.length > 1 && (
                          <select
                            aria-label="Comparison mix"
                            value={compareTarget.id}
                            onChange={(e) => setComparisonId(e.target.value)}
                          >
                            {track.versions.map((v, index) => {
                              if (v.id === version.id) return null;
                              const number = "Mix " + (track.versions.length - index);
                              return (
                                <option key={v.id} value={v.id}>
                                  {v.label === number ? number : v.label + " · " + number}
                                </option>
                              );
                            })}
                          </select>
                        )}
                        <button
                          className="button secondary"
                          onClick={compareMix}
                          aria-label={
                            "Compare with " +
                            compareTarget.label +
                            " at the current position"
                          }
                        >
                          ⇄{" "}
                          {otherMixes.length > 1
                            ? "Switch"
                            : compareTarget.label}
                        </button>
                      </div>
                    )}
                    {!sampleRole && version.id !== track.current_version_id && (
                      <div className="version-banner">
                        You’re listening to an earlier mix. Its notes stay here.
                        <button
                          onClick={() =>
                            choose(track, track.current_version_id)
                          }
                        >
                          Open current mix
                        </button>
                      </div>
                    )}
                    {!sampleRole && (!shareToken || track.approved_version_id) && <MixApproval
                      key={version.id}
                      track={track}
                      version={version}
                      shared={shared}
                      api={api}
                      refresh={refresh}
                      onOpen={(mixId) => {
                        if (choose(track, mixId)) focusDestination.current = { approval: true };
                      }}
                    />}
                    {!shared && !sample && (
                      <SavedVisualizers
                        key={track.id}
                        owner={owner}
                        track={track}
                        returnTo={galleryReturn}
                        onReturnHandled={finishGalleryReturn}
                        createHref={studioLink(version.id, { start: time.toFixed(2) })}
                        studioLink={studioLink}
                        guardLeave={guardLeave}
                      />
                    )}
                  </>
                )}
                </TrackPlayback>
                {version && (
                  <>
                    <section className="notes">
                      <div className="notes-heading">
                        <MixSectionHeading id="conversation-title" tabIndex={-1}>
                          {sampleRole ? "Notes on " + activeMixLabel : "Conversation"} <span>{visibleNotes.length}</span>
                        </MixSectionHeading>
                        {(!shareToken || version.comments.some(c => c.resolved)) && <label className="show-resolved">
                          <input
                            type="checkbox"
                            checked={showResolved}
                            onChange={(e) => setShowResolved(e.target.checked)}
                          />
                          Show resolved
                        </label>}
                      </div>
                      {sampleRole ? <p className="notes-caption">Demo notes stay in this browser.</p> :
                      <p className="notes-caption">
                        Notes on <strong>{activeMixLabel}</strong> · click a
                        timestamp to hear the moment.{canComment && " Reply to keep the same cue."}
                      </p>}
                      {!reviewCue && backToSheet}
                      {returnMix && (
                        <button
                          type="button"
                          className="feedback-link"
                          onClick={() => {
                            if (choose(track, returnMix.id)) focusDestination.current = { handoff: true };
                          }}
                        >
                          Back to revision · {feedbackMixLabel(track.versions, returnMix)}
                        </button>
                      )}
                      {visibleNotes.length ? (
                        <div className="comment-list">
                          {visibleNotes.map((c) => (
                            <article
                              key={c.id}
                              id={"comment-"+c.id}
                              tabIndex={-1}
                              className={
                                "comment " + (c.resolved ? "resolved" : "")
                              }
                            >
                              <div className="avatar comment-avatar">
                                {c.author.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="comment-content">
                                <div className="comment-meta">
                                  <strong>{c.author}</strong>
                                  <button
                                    className="timestamp"
                                    id={"note-cue-" + c.id}
                                    aria-label={wholeNote(c) ? "Play from the start" : "Play note at " + formatNoteTime(c.time)}
                                    aria-describedby={"note-text-" + c.id}
                                    onClick={event => selectNote(c, event.currentTarget)}
                                  >
                                    {wholeNote(c) ? "Whole track" : formatNoteTime(c.time)}
                                  </button>
                                  <span>{shareToken ? new Date(c.created_at).toLocaleString("en-US", {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}) : date(c.created_at)}</span>
                                </div>
                                {c.id === activeNoteId && compareNoteAction}
                                <p id={"note-text-" + c.id}>{listenerText(c)}</p>
                                {c.id === reviewCue?.id && backToSheet}
                                {!!c.resolved && (
                                  <small className="resolved-label">
                                    Resolved
                                  </small>
                                )}
                                <CommentThread note={c} editor={replyEditor} save={saveReply}
                                  author={sampleRole === "producer" ? "Michelangelo" : author}
                                  setAuthor={sampleRole === "producer" ? null : setAuthor}
                                  allowed={canComment || sampleRole === "producer"} />
                              </div>
                              {!shared && !sampleRole && (
                                <button
                                  className={
                                    "icon-button resolve " +
                                    (c.resolved ? "is-resolved" : "")
                                  }
                                  aria-label={
                                    c.resolved ? "Reopen note" : "Resolve note"
                                  }
                                  title={
                                    c.resolved ? "Reopen note" : "Resolve note"
                                  }
                                  disabled={busy || (replyEditor.current?.root === c.id && replyEditor.dirty && !c.resolved)}
                                  onClick={() => changeResolution(c)}
                                >
                                  <Icon name="check" size={17} />
                                </button>
                              )}
                            </article>
                          ))}
                        </div>
                      ) : (
                        !sampleListener && <div className="empty-notes">
                          <Icon name="chat" size={23} />
                          <div>
                            <strong>
                              {version.comments.length
                                ? "No open notes"
                                : "No notes on this mix"}
                            </strong>
                            <p>
                              {otherOpenNotes.length
                                ? otherOpenNotes.length + (otherOpenNotes.length === 1
                                  ? " open note remains on this track."
                                  : " open notes remain on this track.")
                                : version.comments.length
                                ? "The notes on this mix are resolved."
                                : canComment ? "Use Note at while listening to attach feedback to a time." : "This listening link is listen-only."}
                            </p>
                            {otherOpenNotes.length > 0 && (
                              <button
                                type="button"
                                id="review-next-note"
                                className="review-next-note"
                                onClick={() => openReviewNote(otherOpenNotes[0])}
                              >
                                Review next note · {otherOpenNotes[0].mix.label} at {formatNoteTime(otherOpenNotes[0].note.time)}
                              </button>
                            )}
                            {!shared && reviewing && !otherOpenNotes.length && (
                              <button
                                type="button"
                                id="review-next-note"
                                className="review-next-note"
                                onClick={() => openCollection(projectId, filter)}
                              >
                                Back to Needs review
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                      {canComment && <form className="composer" onSubmit={postNote}>
                        <div className="composer-top">
                          <label>
                            <span>Your name</span>
                            <input
                              required
                              maxLength={60}
                              id="note-author"
                              autoComplete="nickname"
                              pattern={".*\\S.*"}
                              aria-label="Your name"
                              value={author}
                              onChange={(e) => setAuthor(e.target.value)}
                            />
                          </label>
                          <span className="composer-mix">{version.label}</span>
                        </div>
                        <label htmlFor="note-body" className="comment-label">Leave a comment</label>
                        <textarea
                          id="note-body"
                          aria-label="Comment"
                          aria-describedby="draft-cue"
                          required
                          readOnly={posting}
                          maxLength={wholeVersion ? 1986 : 2000}
                          placeholder="What do you hear?"
                          value={note}
                          onFocus={() => {
                            const position = readPlayhead();
                            setNoteTime((pinned) => pinned ?? position);
                          }}
                          onChange={(e) => setNote(e.target.value)}
                        />
                        <div className="composer-bottom">
                          <div className="composer-cue">
                            <div className="cue-stamp" id="draft-cue">
                              {wholeVersion?<span>Whole track</span>:<><span>{noteTime === null ? "At" : "Pinned"}</span>
                              <time>{preciseTime(noteTime ?? time)}</time></>}
                            </div>
                            <button
                              type="button"
                              className="use-playhead"
                              aria-pressed={shareToken ? !wholeVersion : undefined}
                              aria-describedby="draft-cue"
                              onClick={() => {setWholeVersion(false);setNoteTime(readPlayhead());}}
                            >
                              Use current time
                            </button>
                            <button className="use-playhead" type="button" aria-pressed={wholeVersion} onClick={()=>setWholeVersion(true)}>Whole track</button>
                          </div>
                          <button
                            className="button primary"
                            disabled={posting || !note.trim()}
                          >
                            {posting ? "Saving…" : "Post note"}
                          </button>
                        </div>
                      </form>}
                    </section>
                  </>
                )}
              </section>
            )}
          </div>
        )}
        <footer>
          <span>Made for MIS325.</span>
          {!shared ? (
            <nav className="workspace-footer-links" aria-label="Product links">
              {guest && !sample && <a href="/try/visualizer/demo" onClick={guardLeave}>Try the visualizer</a>}
              <a href="/welcome" onClick={guardLeave}>Product home</a>
            </nav>
          ) : <span>Afterbounce</span>}
        </footer>
      </main>
      {guestSource?.error && (
        <p className="form-error" role="alert">
          {guestSource.error}
        </p>
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={17} />
          {toast}
        </div>
      )}
      {comparing && !shared && comparisonEntry && (
        <MixComparison key={comparisonEntry.sourceId} Dialog={Modal} track={track} version={version}
          entry={comparisonEntry} sourceA={version && audioUrl(version)}
          volume={volume} guest={guest} onClose={closeComparison} />
      )}
      {modal === "project-link" && !guest && !shared && currentProject && (
        <ProjectLinkDialog key={projectId} Dialog={Modal} project={currentProject} hosted={hosted}
          saveLink={async payload => {
            const saved = await api("projects/" + projectId + "/share", "PUT", payload);
            ++loadSequence.current;
            setProjects(list => list.map(p => p.id === projectId ? { ...p, share_token: saved.share_token, share_revision: saved.share_revision } : p));
            return saved;
          }}
          reloadLink={async () => {
            const folders = await refresh();
            const project = folders.find(p => p.id === projectId);
            if (!project) throw new Error("This project is unavailable.");
            return project;
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "arrange" && currentProject && (
        <ProjectOrderEditor key={projectId} Dialog={Modal} project={currentProject} tracks={tracks}
          saveOrder={async payload => {
            const result = await api("projects/" + projectId + "/order", "PUT", payload);
            // Prevent an older poll from restoring the previous sequence after this save.
            ++loadSequence.current;
            setProjects(list => list.map(p => p.id === projectId ? { ...p, track_ids: result.track_ids } : p));
          }}
          reloadOrder={async () => {
            const folders = await refresh();
            const project = folders.find(p => p.id === projectId);
            if (!project) throw new Error("This project is unavailable.");
            return project.track_ids;
          }}
          onSaved={() => {
            adjustView({ sort: "project" });
            setModal(null);
            setToast("Listening order saved.");
          }}
          onClose={() => setModal(null)}
        />
      )}
      {(modal === "new-project" || modal === "rename-project") && (
        <Modal
          title={modal === "rename-project" ? "Rename project" : "New project"}
          onClose={() => setModal(null)}
        >
          <ProjectForm
            initial={modal === "rename-project" ? currentProject?.name : ""}
            onSave={async (name) => {
              const renaming = modal === "rename-project";
              const p = await api(
                renaming ? "projects/" + projectId : "projects",
                renaming ? "PATCH" : "POST",
                { name },
              );
              await refresh();
              setModal(null);
              if (!renaming) openCollection(p.id);
            }}
          />
        </Modal>
      )}
      {(modal === "file-track" || modal === "add-existing") && (
        <Modal
          title={
            modal === "file-track" ? "Move track to project" : "Choose a track"
          }
          onClose={() => setModal(null)}
        >
          <div className="project-picker">
            {error && <p role="alert">{error}</p>}
            {modal === "add-existing" ? (
              tracks
                .filter((t) => !currentProject?.track_ids.includes(t.id))
                .map((t) => (
                  <button
                    disabled={busy}
                    key={t.id}
                    onClick={() =>
                      action(async () => {
                        await api(
                          "projects/" + projectId + "/tracks/" + t.id,
                          "PUT",
                        );
                        setModal(null);
                      })
                    }
                  >
                    {t.title}
                  </button>
                ))
            ) : (
              <>
                {projects.map((p) => (
                  <button
                    disabled={busy}
                    aria-pressed={filedUnder?.id === p.id}
                    key={p.id}
                    onClick={() =>
                      action(async () => {
                        await api(
                          "projects/" + p.id + "/tracks/" + track.id,
                          "PUT",
                        );
                        followFiledTrack(p.id);
                      })
                    }
                  >
                    {p.name}
                  </button>
                ))}
                {filedUnder && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      action(async () => {
                        await api(
                          "projects/" + filedUnder.id + "/tracks/" + track.id,
                          "DELETE",
                        );
                        followFiledTrack("");
                      })
                    }
                  >
                    Remove from project
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => setModal("create-and-file")}
                >
                  + New project
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {modal === "create-and-file" && (
        <Modal
          title="New project for this track"
          onClose={() => setModal(null)}
        >
          <ProjectForm
            onSave={async (name) => {
              const p = await api("projects", "POST", { name });
              await refresh();
              setModal("file-track");
              await action(async () => {
                await api("projects/" + p.id + "/tracks/" + track.id, "PUT");
                followFiledTrack(p.id);
              });
            }}
          />
        </Modal>
      )}
      {(modal === "upload" || modal === "demo" || modal === "revision") && (
        <Modal
          title={modal === "revision" ? "Add a new mix" : "Add a track"}
          onClose={() => {
            if (!busy) setModal(null);
          }}
        >
          {modal === "upload" && currentProject && (
            <p className="import-context">
              Adding to <strong>{currentProject.name}</strong>
            </p>
          )}
          <UploadForm
            guest={guest}
            track={modal === "revision" ? track : null}
            feedbackVersions={modal === "revision" ? track?.versions : undefined}
            startWithDemo={modal === "demo"}
            initialFiles={modal === "upload" ? initialFiles : undefined}
            projectId={modal === "upload" ? projectId : undefined}
            destination={modal === "upload" ? currentProject?.name : undefined}
            busy={busy}
            onFinished={(count) => {
              setModal(null);
              const destination = currentProject?.name || "your library";
              setToast(
                modal === "revision"
                  ? "New mix saved. Earlier mixes and notes are intact."
                  : count === 1
                    ? "Track added to " + destination + "."
                    : count + " tracks added to " + destination + ".",
              );
            }}
            onSave={async (form, savedCount, { batch = false } = {}) => {
              if (
                !batch && !savedCount &&
                note &&
                !window.confirm(
                  "Uploading this audio will switch mixes and discard your unsent note. Continue?",
                )
              )
                return false;
              setBusy(true);
              try {
                const upload = hosted
                  ? await uploadHostedAudio(form)
                  : { track: await api("upload", "POST", form) };
                const saved = upload.track;
                // A later revision can be current by the time this upload is acknowledged.
                const uploadedMixId = upload.versionId ?? saved.current_version_id;
                // A library read started before this save can still be in flight.
                ++loadSequence.current;
                setTracks((current) =>
                  current.some((item) => item.id === saved.id)
                    ? current.map((item) =>
                        item.id === saved.id ? saved : item,
                      )
                    : [saved, ...current],
                );
                setLoading(false);
                revealUpload(saved, uploadedMixId, batch, savedCount);
              } finally {
                setBusy(false);
              }
            }}
          />
        </Modal>
      )}
      {modal === "edit" && track && version && (
        <Modal title="Track details" onClose={() => setModal(null)}>
          <EditForm
            key={version.id}
            api={api}
            guest={guest}
            track={track}
            version={version}
            onSaved={async () => {
              await refresh();
              setModal(null);
              setToast("Track details saved.");
            }}
          />
        </Modal>
      )}
      {modal === "guest-share" && track && (
        <Modal title="Share a listening link" onClose={() => setModal(null)}>
          <p className="modal-description">
            Copy <strong>{track.title}</strong> and its mix history to your private
            library. You can then choose who gets a listening link. The guest
            original stays in this browser.
          </p>
          {canSignIn ? (
            <div className="track-actions">
              <a className="button primary" href={guestCopyHref} onClick={guardLeave}>
                Continue to copy
              </a>
            </div>
          ) : (
            <p className="field-help">
              Accounts are available on the hosted site.
            </p>
          )}
        </Modal>
      )}
      {modal === "track-tools" && !shared && track && version && (
        <Modal title="Track tools" onClose={() => setModal(null)}>
          <div className="track-tools">
            <p>{track.title} · {activeMixLabel}</p>
            <button onClick={() => setModal("edit")}>Edit track details <span>Title, tags and mix information</span></button>
            <button onClick={() => setModal("file-track")}>Move to project <span>{filedUnder?.name || "Unfiled track"}</span></button>
            <a href={audioUrl(version, true)} download={guest ? version.filename : undefined}>Download {version.label}<span>Original audio file</span></a>
            <a href={"/settings/appearance" + (guest ? "?guest=1" : "")} onClick={leaveForPreferences}>Workspace appearance <span>Color, motion and visualizer defaults</span></a>
          </div>
        </Modal>
      )}
      {modal === "brief" && !shared && track && version && (
        <Modal title="Revision brief" onClose={() => setModal(null)}>
          <RevisionBrief track={track} version={version} guest={guest} volume={volume}
            onCheck={() => audio.current?.pause()}
            onResolve={(mix, cue) => setSheetNoteResolved({track, mix, note: cue}, true)} onOpen={(mix, cue) => {
            if (choose(track, mix.id, null, cue.id)) setModal(null);
          }} />
        </Modal>
      )}
      {modal === "share" && !shared && !guest && track && version && (
        <TrackShareDialog key={track.id} Dialog={Modal} track={track} version={version} hosted={hosted}
          readPlayhead={readPlayhead}
          saveAccess={enabled => saveTrackSharing({ enabled }, true)}
          savePermissions={changes => saveTrackSharing(changes, false)}
          onClose={() => setModal(null)} />
      )}
    </div>
  );
}

function EditForm({ api, guest, track, version, onSaved }) {
  const [original, setOriginal] = useState(() => ({
    title: track.title,
    ...splitMood(track.tags),
    bpm: String(version.bpm ?? ""),
    musical_key: version.musical_key || "",
  }));
  const [baseHandoff, setBaseHandoff] = useState(version.change_note || "");
  const [draftHandoff, setDraftHandoff] = useState(baseHandoff);
  const [conflict, setConflict] = useState(null);
  const handoffField = useRef(null);
  const unacknowledgedHandoff = useRef(null);
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  function resolveConflict(useSaved) {
    setBaseHandoff(conflict);
    if (useSaved) setDraftHandoff(conflict);
    setConflict(null);
    handoffField.current?.focus();
  }
  async function readSavedHandoff() {
    const latest = await api("tracks/" + track.id);
    const mix = latest.versions.find((item) => item.id === version.id);
    if (!mix) throw new Error("This mix is no longer available.");
    return mix.change_note || "";
  }
  async function saveMix(changes) {
    let expected = baseHandoff;
    const desired = draftHandoff.trim();
    // A dropped response can leave a write committed. Reconcile before a retry.
    if (unacknowledgedHandoff.current !== null) {
      const saved = await readSavedHandoff();
      const previousAttempt = unacknowledgedHandoff.current;
      unacknowledgedHandoff.current = null;
      if (saved !== expected && saved !== previousAttempt && saved !== desired) {
        setConflict(saved);
        return false;
      }
      expected = saved;
      setBaseHandoff(saved);
    }
    if (desired !== expected) {
      changes.change_note = desired;
      changes.expected_change_note = expected;
      unacknowledgedHandoff.current = desired;
    }
    if (!Object.keys(changes).length) return true;
    try {
      await api("versions/" + version.id, "PATCH", changes);
    } catch (err) {
      if (err.status >= 400 && err.status < 500)
        unacknowledgedHandoff.current = null;
      if (err.status !== 409 || !Object.hasOwn(changes, "change_note")) throw err;
      const saved = await readSavedHandoff();
      if (saved !== desired) {
        setConflict(saved);
        return false;
      }
      // Another save already applied this text. Preserve any pending mix edits.
      delete changes.change_note;
      delete changes.expected_change_note;
      setBaseHandoff(saved);
      if (Object.keys(changes).length)
        await api("versions/" + version.id, "PATCH", changes);
    }
    unacknowledgedHandoff.current = null;
    setBaseHandoff(desired);
    return true;
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (saving || conflict !== null) return;
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const trackChanges = {};
        const mixChanges = {};
        setSaving(true);
        setError("");
        try {
          if (data.title !== original.title) trackChanges.title = data.title;
          if (data.tags !== original.tags || data.mood !== original.mood) {
            trackChanges.tags = withMood(data.tags, data.mood);
            if (trackChanges.tags.length > 300)
              throw new Error(
                "Shorten the tags and mood to 300 characters combined.",
              );
          }
          if (data.bpm !== original.bpm) mixChanges.bpm = data.bpm;
          if (data.musical_key !== original.musical_key)
            mixChanges.musical_key = data.musical_key;
          if (!(await saveMix(mixChanges))) return;
          setOriginal((previous) => ({
            ...previous,
            bpm: data.bpm,
            musical_key: data.musical_key,
          }));
          if (Object.keys(trackChanges).length) {
            await api("tracks/" + track.id, "PATCH", trackChanges);
            setOriginal((previous) => ({
              ...previous,
              title: data.title,
              tags: data.tags,
              mood: data.mood,
            }));
          }
          await onSaved();
        } catch (err) {
          setError(err.message);
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="field">
        Track title
        <input
          name="title"
          required
          disabled={saving}
          defaultValue={original.title}
          maxLength={200}
        />
      </label>
      <label className="field">
        Mood
        <input name="mood" defaultValue={original.mood} maxLength={40} disabled={saving} />
      </label>
      <label className="field">
        Tags
        <input name="tags" defaultValue={original.tags} maxLength={300} disabled={saving} />
      </label>
      <p className="modal-description">Mix details for {version.label}</p>
      <MixChangeField
        guest={guest}
        ref={handoffField}
        value={draftHandoff}
        onChange={(e) => setDraftHandoff(e.target.value)}
        disabled={saving}
      />
      {conflict !== null && (
        <div className="handoff-conflict">
          <p role="alert">
            A newer handoff was saved while you were editing. Your draft is still here.
          </p>
          <strong>Currently saved</strong>
          <p className="saved-handoff">
            {conflict || "No handoff is currently saved."}
          </p>
          <div className="track-actions">
            <button
              type="button"
              className="button"
              autoFocus
              onClick={() => resolveConflict(true)}
            >
              Use saved text
            </button>
            <button
              type="button"
              className="button"
              onClick={() => resolveConflict(false)}
            >
              Keep my draft
            </button>
          </div>
        </div>
      )}
      <div className="form-row">
        <label className="field">
          BPM
          <input
            name="bpm"
            type="number"
            min="20"
            max="300"
            step=".1"
            defaultValue={original.bpm}
            disabled={saving}
          />
        </label>
        <label className="field">
          Key
          <input
            name="musical_key"
            maxLength={16}
            defaultValue={original.musical_key}
            disabled={saving}
          />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        disabled={saving || conflict !== null}
        className="button primary full"
      >
        {saving ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}
