"use client";

import { useEffect, useRef, useState } from "react";
import { exportHook, recordingFormat } from "../../lib/export-hook";
import { visualizerStyles } from "../../lib/visualizer-styles.mjs";

// Keep the encoder alive when the editor closes. Only one canvas and audio
// graph run at once, so making more cuts doesn't compete for recording frames.
export function useExports() {
  const tasks = useRef([]),
    active = useRef(null),
    nextId = useRef(0);
  const [videos, setVideos] = useState([]);

  function publish() {
    const keep = [];
    let finished = 0;
    for (const job of tasks.current) {
      if ((job.url || job.error) && ++finished > 3) {
        if (job.url) URL.revokeObjectURL(job.url);
      } else keep.push(job);
    }
    tasks.current = keep;
    setVideos(keep.map(({ source, recipe, format, ...view }) => view));
  }

  async function runNext() {
    if (active.current || document.hidden) return;
    const job = tasks.current.findLast((item) => item.state === "queued");
    if (!job) return;
    const controller = new AbortController();
    active.current = controller;
    job.state = "rendering";
    publish();
    try {
      const file = await exportHook(
        job.recipe,
        job.format,
        controller.signal,
        (progress) => {
          if (controller.signal.aborted) return;
          job.progress = progress;
          publish();
        },
        job.source,
      );
      if (controller.signal.aborted) return;
      job.url = URL.createObjectURL(file);
      job.ext = file.type.includes("mp4") ? "mp4" : "webm";
      job.name =
        [job.title, job.label, job.style]
          .join(" - ")
          .replace(/[^\p{L}\p{N} ._-]/gu, "_") +
        "." +
        job.ext;
      job.progress = 100;
      job.state = "ready";
    } catch (error) {
      if (controller.signal.aborted) return;
      const backup = recordingFormat();
      if (job.format.includes("mp4") && backup?.includes("webm")) {
        job.state = "queued";
        job.progress = 0;
        job.format = backup;
        job.ext = "webm";
        job.fallback = true;
      } else {
        job.error = error.message || "Recording stopped. Try a shorter clip.";
        job.state = "failed";
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        publish();
        runNext();
      }
    }
  }

  function enqueue({ recipe, format, source, title, mix }) {
    const job = {
      id: ++nextId.current,
      state: "queued",
      progress: 0,
      recipe,
      format,
      source,
      title,
      trackId: mix.track_id,
      label: mix.label,
      ext: format.includes("mp4") ? "mp4" : "webm",
      duration: (recipe.end - recipe.start).toFixed(1),
      style: visualizerStyles[recipe.settings.style].name,
      aspect: recipe.settings.aspect,
    };
    tasks.current.unshift(job);
    publish();
    runNext();
    return job.id;
  }

  function remove(id) {
    const job = tasks.current.find((item) => item.id === id);
    if (!job) return;
    if (job.state === "rendering") active.current?.abort();
    if (job.url) URL.revokeObjectURL(job.url);
    tasks.current = tasks.current.filter((item) => item !== job);
    publish();
    runNext();
  }

  useEffect(() => {
    const visibility = () => {
      if (!document.hidden) return runNext();
      // requestAnimationFrame stops in hidden tabs. Never offer a frozen video.
      const job = tasks.current.find((item) => item.state === "rendering");
      if (!job) return;
      job.state = "queued";
      job.progress = 0;
      job.restarted = true;
      active.current?.abort();
      publish();
    };
    const warn = (e) => {
      if (tasks.current.some((item) => !item.url && !item.error)) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("beforeunload", warn);
      active.current?.abort();
      active.current = null;
      for (const video of tasks.current)
        if (video.url) URL.revokeObjectURL(video.url);
      tasks.current = [];
    };
  }, []);
  return {
    videos,
    enqueue,
    remove,
    full: videos.filter((v) => !v.url && !v.error).length >= 3,
  };
}

export function videoStatus(videos, trackIds) {
  const matches = videos.filter((item) => trackIds.includes(item.trackId));
  const running = matches.find((item) => item.state === "rendering");
  if (running) return "Exporting " + running.progress + "%";
  if (matches.some((item) => item.state === "queued")) return "Video queued";
  if (matches.some((item) => item.url)) return "Video ready";
  if (matches.length) return "Check export";
  return "";
}

export function TrackVideos({ jobs, trackId }) {
  const videos = jobs.videos.filter((item) => item.trackId === trackId);
  if (!videos.length) return null;
  return (
    <section className="session-videos">
      <h2>Recent videos</h2>
      <small>
        Keep this tab visible while exporting. Download before leaving the
        workspace. Only the last three completed clips stay here.
      </small>
      {videos.map((v) => (
        <div className="video-take" key={v.id}>
          <div>
            <strong>
              {v.style} · {v.aspect}
            </strong>{" "}
            <small>
              {v.label} · {v.duration}s
              {v.fallback && " · MP4 unavailable, using WebM"}
            </small>
          </div>
          {v.url ? (
            <>
              <details>
                <summary>Preview video</summary>
                <video
                  controls
                  playsInline
                  preload="metadata"
                  src={v.url}
                  aria-label={v.title + " · " + v.style}
                />
              </details>
              <a href={v.url} download={v.name}>
                Download {v.ext.toUpperCase()} ↓
              </a>
            </>
          ) : (
            <>
              <div>
                {v.error ||
                  (v.state === "queued"
                    ? "Queued"
                    : "Exporting " + v.progress + "%")}
              </div>
              {!v.error && (
                <progress
                  aria-label={v.style + " export"}
                  max={100}
                  value={v.progress}
                />
              )}
              <button className="text-link" onClick={() => jobs.remove(v.id)}>
                {v.error ? "Dismiss" : "Cancel export"}
              </button>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
