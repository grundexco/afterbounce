"use client";
import { useEffect, useRef, useState } from "react";
import { exportHook, preferredFormat } from "../../lib/export-hook.js";

export default function ExportPanel({ recipe, dirty, pausePreview, sourceUrl, onRecording }) {
  const [format, setFormat] = useState(null);
  const [job, setJob] = useState(null);
  const [message, setMessage] = useState("");
  const [download, setDownload] = useState(null);
  const active = useRef(null);
  useEffect(() => {
    preferredFormat().then(setFormat);
    const hidden = () => {
      if (document.hidden) active.current?.abort();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      active.current?.abort();
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  useEffect(
    () => () => {
      if (download) URL.revokeObjectURL(download.url);
    },
    [download],
  );

  async function record() {
    if (!format || !sourceUrl || dirty || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    onRecording?.(true);
    pausePreview();
    setMessage("");
    const label = recipe.name + " · save " + recipe.revision;
    setJob({ label, progress: 0 });
    try {
      const video = await exportHook(
        recipe,
        format,
        controller.signal,
        (progress) => setJob({ label, progress }),
        sourceUrl,
      );
      if (!controller.signal.aborted) {
        const extension = video.type.includes("mp4") ? "mp4" : "webm";
        const base =
          recipe.name.replace(/[^\p{L}\p{N} ._-]/gu, "_").trim() ||
          "Afterbounce hook";
        setDownload({
          id: recipe.id,
          revision: recipe.revision,
          label,
          extension,
          filename: base + " - v" + recipe.revision + "." + extension,
          url: URL.createObjectURL(video),
        });
      }
    } catch (error) {
      setMessage(
        controller.signal.aborted
          ? "Export cancelled."
          : error.message || "Export failed. Try again.",
      );
    } finally {
      active.current = null;
      onRecording?.(false);
      setJob(null);
    }
  }

  const currentReady =
    download?.id === recipe.id && download.revision === recipe.revision;
  return (
    <section className="export-panel" aria-label="Video export">
      {download && (
        <div>
          <a
            className="button secondary"
            href={download.url}
            download={download.filename}
            aria-label={
              "Download " +
              download.extension.toUpperCase() +
              " · " +
              download.label
            }
          >
            Download {download.extension.toUpperCase()}
          </a>
          <p>{download.label}</p>
        </div>
      )}
      {job ? (
        <>
          <progress aria-label="Video export" value={job.progress} max="100" />
          <button
            className="text-button"
            onClick={() => active.current?.abort()}
          >
            Cancel export
          </button>
        </>
      ) : (
        !currentReady && (
          <button
            className="button secondary"
            disabled={!format || !sourceUrl || dirty}
            onClick={record}
          >
            Export hook video
          </button>
        )
      )}
      <p role="status">
        {message ||
          (job
            ? "Recording " + job.label + ". Keep this tab visible."
            : dirty
              ? "Save your changes to export the updated hook."
              : currentReady
                ? "Your clip is ready."
                : format
                  ? "Video with audio · " +
                    (recipe.end - recipe.start).toFixed(1) +
                    " seconds · " +
                    (format.includes("mp4") ? "MP4" : "WebM")
                  : "Video export needs a browser with media recording support.")}
      </p>
    </section>
  );
}
