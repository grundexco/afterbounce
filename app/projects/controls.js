"use client";
import { useState, useLayoutEffect, useRef, useId, useEffect } from "react";
import { drawVisualizer } from "../../lib/visualizer-renderer.js";
import { clock } from "./store";

const symbols = {
  bell: "M18 9a6 6 0 0 0-12 0c0 5-2 6-2 8h16c0-2-2-3-2-8M10 20a2.6 2.6 0 0 0 4 0",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5",
  expand: "m6 9 6 6 6-6",
  play: "M7 4 20 12 7 20Z",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  previous: "M5 4h2v16H5zM19 4 8 12l11 8z",
  next: "M17 4h2v16h-2zM5 4l11 8-11 8z",
  shuffle:
    "M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-5q2-3 4-3h3m-3-3 3 3-3 3",
  repeat: "M4 11V9q0-4 4-4h11l-3-3m3 3-3 3m4 5v2q0 4-4 4H5l3-3m-3 3 3 3",
  queue: "M3 5h18M3 11h11M3 17h8M17 13l5 4-5 4z",
  sound: "M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q5 6 0 12",
  close: "M5 5l14 14M19 5 5 19",
  check: "M4 12l5 5L20 6",
  back: "M20 12H4m7-7-7 7 7 7",
  share: "M12 16V3m-5 5 5-5 5 5M4 13v7h16v-7",
  clip: "M4 3h16v18H4zM10 8l5 4-5 4z",
  star: "M12 3l3 6 6 1-4.5 4.5L18 21l-6-3-6 3 1.5-6.5L3 10l6-1z",
};
export function Glyph({ name, size = 19 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={
        ["play", "pause", "previous", "next"].includes(name)
          ? "currentColor"
          : "none"
      }
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[name]} />
    </svg>
  );
}

export function Dialog({ title, children, onClose }) {
  const ref = useRef(null),
    id = useId();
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
      className="project-dialog"
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && e.target !== document.activeElement)
          onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="round-key"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <Glyph name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Artwork({ seed = "a", demo = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const n = [...seed].reduce((s, c) => s + c.charCodeAt(0), 0);
    const style =
      seed === "demo-morning"
        ? "dyefront"
        : seed === "demo-club"
          ? "halation"
          : demo
            ? "disc"
            : ["halation", "dyefront", "disc", "soapfilm", "slitscan", "phase"][
                n % 6
              ];
    drawVisualizer(ref.current.getContext("2d"), {
      width: 600,
      height: 600,
      time: demo ? 3 : n % 14,
      response: { bass: 0.83, mid: 0.48, treble: 0.12, attack: 0.15 },
      settings: {
        style,
        showTitle: false,
        palette:
          seed === "demo-morning"
            ? "ember"
            : seed === "demo-club"
              ? "ice"
              : demo
                ? "fluoro"
                : ["ember", "ice", "sage", "fluoro"][n % 4],
        edgeToEdge: true,
      },
    });
  }, [seed, demo]);
  return (
    <canvas
      ref={ref}
      width="600"
      height="600"
      aria-hidden="true"
      className="project-art"
    />
  );
}

export function Transport({
  deck,
  mix,
  title,
  artist,
  queue,
  skip,
  shuffle,
  toggleShuffle,
  repeat,
  toggleRepeat,
  cover,
  returnToTrack,
}) {
  const { playing, time, volume, setVolume } = deck;
  const [last, setLast] = useState(0.85);
  return (
    <section className="now-playing" aria-label="Music player">
      <button
        type="button"
        className="deck-meta"
        aria-label={"Open playing track " + title}
        onClick={returnToTrack}
      >
        {cover}
        <div>
          <b>{title}</b>
          <span>
            {artist} · {mix.label}
          </span>
        </div>
      </button>
      <div className="deck-center">
        <div className="deck-buttons">
          <button
            aria-label="Shuffle"
            aria-pressed={shuffle}
            onClick={toggleShuffle}
          >
            <Glyph name="shuffle" size={17} />
          </button>
          <button aria-label="Previous" onClick={() => skip(-1)}>
            <Glyph name="previous" />
          </button>
          <button
            className="play-key"
            aria-label={playing ? "Pause" : "Play"}
            onClick={deck.toggle}
          >
            <Glyph name={playing ? "pause" : "play"} size={21} />
          </button>
          <button aria-label="Next" onClick={() => skip(1)}>
            <Glyph name="next" />
          </button>
          <button
            aria-label="Repeat"
            aria-pressed={repeat}
            onClick={toggleRepeat}
          >
            <Glyph name="repeat" size={17} />
          </button>
        </div>
        <div className="deck-time">
          <span>{clock(time)}</span>
          <input
            aria-label="Playback position"
            type="range"
            min="0"
            max={mix.duration}
            value={time}
            step=".01"
            onChange={(e) => deck.seek(+e.target.value)}
          />
          <span>{clock(mix.duration)}</span>
        </div>
      </div>
      <div className="deck-right">
        <button aria-label="Queue" onClick={queue}>
          <Glyph name="queue" size={21} />
        </button>
        <button
          aria-label={volume ? "Mute" : "Unmute"}
          aria-pressed={!volume}
          onClick={() => {
            if (volume) setLast(volume);
            setVolume(volume ? 0 : last);
          }}
        >
          <Glyph name="sound" />
        </button>
        <input
          type="range"
          aria-label="Volume"
          min={0}
          max={1}
          step=".01"
          value={volume}
          onChange={(e) => setVolume(+e.target.value)}
        />
      </div>
    </section>
  );
}
