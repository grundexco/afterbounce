"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import LookControls, { looks } from "./looks";
import MotionControls, { motions } from "./motion";
import { ApplyKit } from "./workflow-editor";
import WorkflowControls, { workflows } from "./workflows";
import AmbitionControls, { ambitions } from "./ambitions";
import { FaceChoice, Thumb } from "./workflow-shared";
import { KeyPicker, TempoStepper } from "../visualizer/music-controls";
import { useLabCanvas } from "./lab-canvas";
import useLabPlayer from "./use-lab-player";
import { useWorldArt } from "./use-world-art";
import {
  groups,
  defaultIdea,
  groupOf,
  initialConfig,
  decisions,
  cleanReviews,
  reviewText,
  downloadFile,
  sampleLabels,
  validIdea,
} from "./lab-core.mjs";
import "./lab.css";
import "./world-fonts.css";
import { worldFaces, worldFor, worlds, revisions } from "./worlds.mjs";

const ideas = [...looks, ...motions, ...workflows, ...ambitions, ...worlds];
const isArtwork = (id) => id <= 14 || Boolean(worldFor(id));
const pad = (n) => String(n).padStart(2, "0");
const clock = (n) => Math.floor(n / 60) + ":" + pad(Math.floor(n % 60));
const revisionIdeas = revisions.map((id) => ideas[id - 1]);
const href = (id, remix = false) => "/lab?idea=" + id + (remix ? "&set=remix" : "");
function Icon({ name, size = 20 }) {
  const paths = {
    play: <path d="m8 4 13 8-13 8z" fill="currentColor" stroke="none" />,
    pause: (
      <>
        <path d="M7 5v14M17 5v14" strokeWidth="4" />
      </>
    ),
    index: (
      <>
        <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
      </>
    ),
    next: <path d="m9 5 7 7-7 7" />,
    prev: <path d="m15 5-7 7 7 7" />,
    close: <path d="m5 5 14 14M19 5 5 19" />,
  };
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
function useReviews(storageKey) {
  const [rows, setRows] = useState({});
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    function refresh(event) {
      if (event && event.key !== null && event.key !== storageKey) return;
      try {
        setRows(cleanReviews(JSON.parse(localStorage.getItem(storageKey) || "{}")));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [storageKey]);
  function updateReview(id, part) {
    function changed(old) {
      return cleanReviews({ ...old, [id]: { ...old[id], ...part } });
    }
    try {
      const merged = changed(
        storageError ? rows : cleanReviews(JSON.parse(localStorage.getItem(storageKey) || "{}")),
      );
      localStorage.setItem(storageKey, JSON.stringify(merged));
      setRows(merged);
      setStorageError(false);
    } catch {
      setRows(changed);
      setStorageError(true);
    }
  }
  return { rows, storageError, updateReview };
}

export default function Lab({ initialId, initialTime, initialRemix }) {
  const [remix, setRemix] = useState(initialRemix && revisions.includes(initialId));
  const [id, setId] = useState(initialId),
    [config, setConfig] = useState(() => initialConfig(initialId));
  const original = useReviews("afterbounce:idea-review:v1");
  const revision = useReviews("afterbounce:idea-review:remix:v1");
  const { rows, storageError, updateReview } = remix ? revision : original;
  const [expanded, setExpanded] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All");
  const cache = useRef({}),
    trackDetails = useRef({}),
    canvasRef = useRef(null),
    dialog = useRef(null),
    panel = useRef(null),
    head = useRef(null),
    previousIdea = useRef(initialId),
    now = useRef(null);
  const patch = useCallback(
    (part) => setConfig((old) => ({ ...old, ...(typeof part === "function" ? part(old) : part) })),
    [],
  );
  const player = useLabPlayer(canvasRef, config.source, patch, initialTime);
  const art = useWorldArt(id);
  useLabCanvas(id, config, player, art.image);
  useEffect(() => {
    player.setMono(id === 22 && config.monitorMono);
  }, [id, config.monitorMono, player.setMono]);
  useEffect(() => {
    for (const f of [
      '700 20px "AB Bricolage"',
      '700 20px "AB Barlow"',
      '600 20px "AB Manrope"',
      'italic 600 20px "AB Bodoni"',
      ...worldFaces.map(([slug, , weight]) => weight + ' 20px "AB ' + slug + '"'),
    ])
      document.fonts?.load(f).catch(() => {});
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const escape = (e) => {
      if (e.key === "Escape" && !dialog.current?.open) setExpanded(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded]);
  const current = ideas[id - 1],
    group = groupOf(id);
  const position = remix ? revisions.indexOf(id) : id - 1;
  const total = remix ? revisions.length : ideas.length;
  const previous = remix ? revisions[position - 1] : id - 1;
  const following = remix ? revisions[position + 1] : id + 1;
  now.current = { id, config, player, remix };
  const selectIdea = useCallback((next, push = true, at = 0, inSet = now.current.remix) => {
    next = validIdea(next);
    const inRemix = inSet && revisions.includes(next);
    setRemix(inRemix);
    const { id: prior, config: c, player: p } = now.current;
    if (dialog.current?.open) dialog.current.close();
    if (next !== prior) {
      cache.current[prior] = prior === 44 ? { ...c, ambitionShot: null } : c;
      if (worldFor(prior) || now.current.remix) {
        const { title, artist, bpm, key, aspect } = c;
        trackDetails.current = { title, artist, bpm, key, aspect };
      }
      const stored = cache.current[next] || initialConfig(next);
      const cfg = worldFor(next) || inRemix ? { ...stored, ...trackDetails.current } : stored;
      const continuous =
        push &&
        (isArtwork(next) || next <= 16) &&
        (isArtwork(prior) || prior <= 16) &&
        !p.recording &&
        p.playing &&
        c.source === cfg.source;
      if (!continuous) {
        p.cancelRecording();
        p.pause();
        p.switchSource(cfg.source, at, false);
      }
      p.setMessage("");
      setExpanded(false);
      setConfig(cfg);
      setId(next);
    } else if (!push) p.seek(at);
    if ((next !== prior || inRemix !== now.current.remix) && panel.current) panel.current.scrollTop = 0;
    if (push && (next !== prior || inRemix !== now.current.remix))
      window.history.pushState(null, "", href(next, inRemix));
  }, []);
  // Announce the new heading before the user can focus a control in that study.
  useLayoutEffect(() => {
    if (previousIdea.current === id) return;
    previousIdea.current = id;
    head.current?.focus({ preventScroll: true });
  }, [id]);
  useEffect(() => {
    const pop = () => {
      const p = new URLSearchParams(location.search);
      const inSet = p.get("set") === "remix";
      selectIdea(
        p.get("idea") ?? (inSet ? revisions[0] : defaultIdea),
        false,
        Number(p.get("t")) || 0,
        inSet,
      );
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [selectIdea]);
  useEffect(() => {
    function step(event) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.repeat
      )
        return;
      if (dialog.current?.open || expanded || player.recording || document.querySelector("dialog[open]"))
        return;
      if (
        event.target.closest?.(
          'input,textarea,select,[contenteditable],[role="slider"],.key-picker,.wf-chooser,.am-light',
        )
      )
        return;
      const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (offset && position + offset >= 0 && position + offset < total) {
        event.preventDefault();
        selectIdea(offset < 0 ? previous : following);
      }
    }
    window.addEventListener("keydown", step);
    return () => window.removeEventListener("keydown", step);
  }, [position, total, previous, following, selectIdea, expanded, player.recording]);
  function openIndex() {
    setQuery("");
    setFilter("All");
    setBrowsing(true);
    dialog.current.showModal();
    requestAnimationFrame(() => {
      const list = dialog.current?.querySelector(".lb-catalog-list");
      if (list) list.scrollTop = 0;
    });
  }
  function exportReview(inRemix) {
    downloadFile(
      new Blob(
        [inRemix ? reviewText(revision.rows, revisionIdeas, true) : reviewText(original.rows, ideas)],
        { type: "text/markdown;charset=utf-8" },
      ),
      inRemix ? "Afterbounce revision review.md" : "Afterbounce idea review.md",
    );
  }
  const count = (remix ? revisionIdeas : ideas).filter((i) => rows[i.id]?.vote).length;
  const matches = ideas.filter(
    (i) =>
      (filter === "All" ||
        (filter === "Undecided" ? !original.rows[i.id]?.vote : original.rows[i.id]?.vote === filter)) &&
      (!query ||
        (pad(i.id) + " " + i.name + " " + i.description + " " + groupOf(i.id).name)
          .toLowerCase()
          .includes(query.toLowerCase().trim())),
  );
  const Controls = isArtwork(id)
    ? LookControls
    : id <= 22
      ? MotionControls
      : id <= 36
        ? WorkflowControls
        : AmbitionControls;
  function recordStudy() {
    const from = player.time > player.duration - 1 ? 0 : player.time;
    if (from === 0) player.seek(0);
    void player.recordClip(Math.min(8, player.duration - from), pad(id) + " " + current.name);
  }
  const toggle = () => {
    if (player.recording) return;
    if (player.playing) player.pause();
    else void player.play();
  };
  const prior = original.rows[id];
  const feedback = (
    <div className={remix ? "lb-review lb-round" : "lb-review"} key={href(id, remix)}>
      <label htmlFor="lab-note">{remix ? "Round 2 feedback" : "Your note"}</label>
      <textarea
        id="lab-note"
        rows="2"
        maxLength="1200"
        placeholder={remix ? "What should stay or change?" : "What would make this worth keeping?"}
        value={rows[id]?.note || ""}
        onChange={(e) => updateReview(id, { note: e.target.value })}
      />
      <div className="lb-review-meta">
        <span>
          {storageError
            ? "Device storage unavailable. Export to keep your review."
            : "Saved in this browser"}
        </span>
        <button onClick={() => exportReview(remix)}>
          {remix ? "Export round 2 ↓" : "Export review ↓"}
        </button>
      </div>
      {remix && prior && (
        <details className="lb-prior">
          <summary>Original feedback</summary>
          {prior.vote && <strong>{prior.vote}</strong>}
          {prior.note && <p>{prior.note}</p>}
        </details>
      )}
    </div>
  );
  return (
    <main className="idea-lab" data-expanded={expanded}>
      <header className="lb-header">
        <a className="lb-wordmark" href="/try">
          Afterbounce
        </a>
        <span className="lb-divider">/</span>
        <span>Idea lab</span>
        <button className="lb-index" onClick={openIndex}>
          <Icon name="index" size={16} />
          Browse all {ideas.length}
        </button>
      </header>
      <div className="lb-workspace">
        <section className="lb-monitor" aria-label="Artwork and audio preview">
          <div className="lb-mat">
            <button
              className="lb-expand"
              title={expanded ? "Show controls" : "Enlarge artwork"}
              aria-label={expanded ? "Show controls" : "Enlarge artwork"}
              onClick={() => setExpanded(!expanded)}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path
                  d={
                    expanded
                      ? "M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"
                      : "M4 9V4h5m6 0h5v5M9 20H4v-5m16 0v5h-5"
                  }
                />
              </svg>
            </button>
            <div
              className="lb-art"
              style={{
                aspectRatio: config.aspect.replace(":", "/"),
                "--ar": config.aspect === "16:9" ? 16 / 9 : config.aspect === "1:1" ? 1 : 9 / 16,
              }}
            >
              <canvas ref={canvasRef} aria-label={current.name + " artwork"} width="450" height="800" />
              {art.loading && (
                <div className="lb-loading-art" role="status">
                  {art.error ? <button onClick={art.retry}>Retry artwork</button> : "Loading artwork…"}
                </div>
              )}
              {config.safeGuides && (
                <div className="lb-safe" aria-hidden="true">
                  <i>Right rail</i>
                  <b>Captions</b>
                </div>
              )}
              {!player.recording && !art.loading && (
                <button
                  className="lb-cover-play"
                  aria-label={player.playing ? "Pause artwork preview" : "Play artwork preview"}
                  onClick={toggle}
                >
                  {!player.playing && (
                    <span>
                      <Icon name="play" size={29} />
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
          <div className="lb-deck">
            <button
              disabled={player.recording}
              className="lb-play"
              aria-label={player.playing ? "Pause preview" : "Play preview"}
              onClick={toggle}
            >
              <Icon name={player.playing ? "pause" : "play"} />
            </button>
            <div className="lb-track">
              <strong>Melody to master</strong>
              <span>Michelangelo · {sampleLabels[config.source]}</span>
            </div>
            <div className="lb-scrub">
              <input
                type="range"
                aria-label="Preview position"
                min="0"
                max={player.duration || 20}
                step=".02"
                value={Math.min(player.time, player.duration)}
                disabled={player.recording}
                onChange={(e) => player.seek(+e.target.value)}
              />
              <span>
                {clock(player.time)} / {clock(player.duration)}
              </span>
            </div>
            <label className="lb-volume">
              Volume
              <input
                type="range"
                aria-label="Preview volume"
                min="0"
                max="1"
                step=".01"
                value={player.volume}
                onChange={(e) => player.setVolume(+e.target.value)}
              />
            </label>
          </div>
          <audio {...player.audioProps} />
        </section>
        <section className="lb-inspector" aria-label="Idea controls and review" inert={expanded}>
          <nav className="lb-nav" aria-label="Idea navigation">
            <span>
              {remix ? "Revised · #" + pad(id) : group.short}{" "}
              <b>
                {pad(position + 1)} / {total}
              </b>
            </span>
            <div>
              <button
                aria-label="Previous idea"
                aria-keyshortcuts="ArrowLeft"
                title="Previous idea (←)"
                disabled={position === 0}
                onClick={() => selectIdea(previous)}
              >
                <Icon name="prev" size={18} />
              </button>
              <button
                aria-label="Next idea"
                aria-keyshortcuts="ArrowRight"
                title="Next idea (→)"
                disabled={position === total - 1}
                onClick={() => selectIdea(following)}
              >
                <Icon name="next" size={18} />
              </button>
            </div>
          </nav>
          <div className="lb-scroll" ref={panel}>
            <div className="lb-intro">
              <h1 ref={head} tabIndex="-1">
                {current.name}
              </h1>
              <p>{current.description}</p>
            </div>
            {remix && feedback}
            <div className="lb-tools">
              {current.tryIt && !remix && <p className="lb-try">{current.tryIt}</p>}
              <Controls
                key={id}
                id={id}
                config={config}
                patch={patch}
                player={player}
                selectIdea={selectIdea}
              />
              {(isArtwork(id) || id === 18) && (
                <details key={id + "-format"} className="lb-design">
                  <summary>{id === 18 ? "Typeface, tempo and format" : "Credits and format"}</summary>
                  <div className="ab-workflow">
                    {id !== 18 && (
                      <>
                        <label>
                          Title
                          <input
                            maxLength="100"
                            value={config.title}
                            onChange={(e) => patch({ title: e.target.value })}
                          />
                        </label>
                        <label>
                          Artist
                          <input
                            maxLength="100"
                            value={config.artist}
                            onChange={(e) => patch({ artist: e.target.value })}
                          />
                        </label>
                      </>
                    )}
                    {!remix && !worldFor(id) && <ApplyKit patch={patch} />}
                    {!remix && !worldFor(id) && <FaceChoice config={config} patch={patch} />}
                    <TempoStepper value={config.bpm} onChange={(bpm) => patch({ bpm })} />
                    <KeyPicker value={config.key} onChange={(key) => patch({ key })} />
                    <div className="wf-grid" role="group" aria-label="Frame shape">
                      {["9:16", "1:1", "16:9"].map((aspect) => (
                        <button
                          key={aspect}
                          disabled={player.recording}
                          aria-pressed={config.aspect === aspect}
                          onClick={() => patch({ aspect })}
                        >
                          {aspect}
                        </button>
                      ))}
                    </div>
                  </div>
                </details>
              )}
            </div>
            {![30, 31, 35, 36, 41, 42].includes(id) && (
              <div className="lb-save">
                <button
                  disabled={player.recording || art.loading}
                  onClick={() => player.exportStill(pad(id) + " " + current.name + ".png")}
                >
                  Save still
                </button>
                <button disabled={player.recording || art.loading} onClick={recordStudy}>
                  Record up to 8s
                </button>
              </div>
            )}
            {player.message && (
              <div className="lb-status" role="status">
                {player.message}
                {player.recording && <button onClick={player.cancelRecording}>Cancel recording</button>}
              </div>
            )}
            {current.scope && !remix && <p className="lb-scope">{current.scope}</p>}
            {!remix && feedback}
          </div>
          <div className="lb-vote" role="group" aria-label="Your decision">
            <span aria-live="polite">
              {count} / {total} reviewed
            </span>
            <div>
              {decisions.map((v) => (
                <button
                  key={v}
                  aria-pressed={rows[id]?.vote === v}
                  onClick={() => updateReview(id, { vote: rows[id]?.vote === v ? "" : v })}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="lb-catalog-heading"
        className="lb-dialog"
        onClose={() => setBrowsing(false)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="lb-catalog">
          <div className="lb-dialog-head">
            <div>
              <small>Afterbounce / Idea lab</small>
              <h2 id="lb-catalog-heading">Presets and studies</h2>
            </div>
            <button aria-label="Close idea index" onClick={() => dialog.current.close()}>
              <Icon name="close" />
            </button>
          </div>
          <div className="lb-search">
            <input
              type="search"
              aria-label="Search ideas"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button onClick={() => exportReview(false)}>
              {remix ? "Export original ↓" : "Export review ↓"}
            </button>
          </div>
          <div className="lb-filters" role="group" aria-label="Filter review">
            {["All", "Undecided", ...decisions].map((v) => (
              <button aria-pressed={filter === v} key={v} onClick={() => setFilter(v)}>
                {v}
              </button>
            ))}
          </div>
          <div className="lb-catalog-list">
            {filter === "All" && !query && (
              <button className="lb-revisions" onClick={() => selectIdea(revisions[0], true, 0, true)}>
                Review 20 revised looks <Icon name="next" size={16} />
              </button>
            )}
            {groups.map((g) => {
              const list = matches.filter((i) => groupOf(i.id) === g);
              return (
                list.length > 0 && (
                  <section key={g.name}>
                    <h3>{g.name}</h3>
                    <div className={worldFor(g.first) ? "lb-items lb-posters" : "lb-items"}>
                      {list.map((i) => (
                        <a
                          key={i.id}
                          aria-current={i.id === id ? "page" : undefined}
                          href={href(i.id)}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                            e.preventDefault();
                            selectIdea(i.id, true, 0, false);
                          }}
                        >
                          <small>{pad(i.id)}</small>
                          {isArtwork(i.id) && browsing && (
                            <Thumb
                              config={initialConfig(i.id)}
                              aspect={worldFor(i.id) ? "9:16" : "1:1"}
                            />
                          )}
                          <span>{i.name}</span>
                          {original.rows[i.id]?.vote && <em>{original.rows[i.id].vote}</em>}
                        </a>
                      ))}
                    </div>
                  </section>
                )
              );
            })}
            {!matches.length && <p>No ideas match this filter.</p>}
          </div>
        </div>
      </dialog>
    </main>
  );
}
