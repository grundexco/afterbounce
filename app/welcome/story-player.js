"use client";
import { useState } from "react";
import { story } from "../../lib/session-story.mjs";
import { useDeck } from "../use-deck";

export default function StoryPlayer() {
  const [index, select] = useState(0);
  const mix = story[index];
  const player = useDeck(mix.url, mix.trim);
  const { playing, time } = player;
  const playerSurface = (
    <section
      className="landing-player"
      aria-label="Melody to master by Michelangelo"
      style={{ "--mix-ink": mix.color }}
    >
      <div className="landing-sleeve">
        <div
          className="landing-turntable"
          aria-hidden="true"
          style={{ "--turn": time * 34 + index * 90 + "deg" }}
        >
          <div className="landing-disc">
            <div className="landing-disc-label">
              <span>0{index + 1}</span>
            </div>
          </div>
        </div>
        <div className="landing-track">
          <p>
            {mix.day} · 0{index + 1} / 04
          </p>
          <h2>
            Melody
            <br />
            to master
          </h2>
          <span>Michelangelo</span>
        </div>
      </div>
      <div className="landing-deck">
        <div className="landing-transport">
          <button
            type="button"
            disabled={!player.ready}
            aria-label={playing ? "Pause sample" : "Play sample"}
            onClick={player.toggle}
          >
            <span
              aria-hidden="true"
              className={playing ? "landing-pause" : "landing-play"}
            />
          </button>
          <div className="landing-progress">
            <div className="landing-bars" aria-hidden="true">
              {mix.peaks
                .filter((_, i) => !(i % 3))
                .map((peak, i, a) => (
                  <i
                    key={i}
                    data-played={i / a.length < time / 20}
                    style={{
                      "--peak-height":
                        Math.min(1, peak / Math.max(...mix.peaks, 0.01)) **
                        0.85,
                    }}
                  />
                ))}
            </div>
            <input
              aria-label="Sample position"
              type="range"
              min="0"
              max="20"
              step=".05"
              value={time}
              onChange={(e) => player.seek(+e.target.value)}
            />
            <div className="landing-time">
              <span>
                {player.loading
                  ? "Loading audio…"
                  : "Switch versions at the same spot"}
              </span>
              <span>0:{String(Math.floor(time)).padStart(2, "0")} / 0:20</span>
            </div>
          </div>
          <audio {...player.props} />
        </div>
        <div
          className="landing-mix-selector"
          role="group"
          aria-label="Choose a version"
        >
          {story.map((item, i) => (
            <button
              key={item.id}
              aria-pressed={index === i}
              onClick={() => {
                if (index !== i) {
                  player.prepare(
                    player.position() >= 19.98 ? 0 : player.position(),
                  );
                  select(i);
                }
              }}
            >
              <span className="landing-mix-letter" aria-hidden="true">
                {i + 1}
              </span>
              {item.label}
            </button>
          ))}
        </div>
        <div className="album-comment" key={index} aria-live="polite">
          <strong>{mix.guest}</strong>{" "}
          <span>at 0:{String(Math.floor(mix.time)).padStart(2, "0")}</span>
          <p>{mix.idea}</p>
        </div>
        {player.error && (
          <p className="landing-audio-error" role="alert">
            {player.error}
          </p>
        )}
      </div>
    </section>
  );

  const projectPath =
    index || time > 0
      ? "/demo/listen?" +
        new URLSearchParams({
          mix: mix.id,
          at: Math.min(19.99, time).toFixed(2),
        })
      : "/demo/listen";
  return (
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-pitch">
        <p className="landing-kicker">Music in progress</p>
        <h1 id="landing-title">
          One link.
          <br />
          Every mix<span>.</span>
        </h1>
        <p className="landing-description">
          Share a song you’re working on. Friends can point to the exact second
          they’d change. Post your next version on the same link.
        </p>
        <div className="landing-actions">
          <a className="landing-primary" href={projectPath}>
            Try the demo <span aria-hidden="true">↗</span>
          </a>
          <p>No account needed. Guest changes reset on reload.</p>
        </div>
      </div>
      <div className="landing-example">{playerSurface}</div>
    </section>
  );
}
