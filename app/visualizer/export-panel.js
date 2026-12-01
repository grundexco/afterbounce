"use client";
import { useEffect, useRef, useState } from "react";
import { exportHook, recordingFormat } from "../../lib/export-hook.js";

export default function ExportPanel({ recipe, pausePreview }) {
  const [format, setFormat] = useState(null);
  const [progress, setProgress] = useState(null);
  const [message, setMessage] = useState("");
  const [download, setDownload] = useState("");
  const active = useRef(null);
  useEffect(() => {
    setFormat(recordingFormat());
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
      if (download) URL.revokeObjectURL(download);
    },
    [download],
  );

  async function record() {
    if (!format || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    pausePreview();
    setMessage("");
    setProgress(0);
    try {
      const video = await exportHook(
        recipe,
        format,
        controller.signal,
        setProgress,
      );
      if (!controller.signal.aborted) setDownload(URL.createObjectURL(video));
    } catch (error) {
      setMessage(
        controller.signal.aborted
          ? "Export cancelled."
          : error.message || "Export failed. Try again.",
      );
    } finally {
      active.current = null;
      setProgress(null);
    }
  }
  const extension = format?.includes("mp4") ? "mp4" : "webm";
  const filename =
    recipe.name.replace(/[^\p{L}\p{N} ._-]/gu, "_").trim() ||
    "Afterbounce hook";
  return (
    <section className="export-panel" aria-label="Video export">
      {download ? (
        <a
          className="button secondary"
          href={download}
          download={filename + "." + extension}
        >
          Download {extension.toUpperCase()}
        </a>
      ) : progress !== null ? (
        <>
          <progress aria-label="Video export" value={progress} max="100" />
          <button
            className="text-button"
            onClick={() => active.current?.abort()}
          >
            Cancel export
          </button>
        </>
      ) : (
        <button
          className="button secondary"
          disabled={!format}
          onClick={record}
        >
          Export hook video
        </button>
      )}
      <p role="status">
        {message ||
          (download
            ? "Your clip is ready."
            : progress !== null
              ? "Recording your hook. Keep this tab visible."
              : format
                ? `Video with audio · ${(recipe.end - recipe.start).toFixed(1)} seconds · ${extension.toUpperCase()}`
                : "Video export needs a browser with media recording support.")}
      </p>
    </section>
  );
}
