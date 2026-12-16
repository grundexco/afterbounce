"use client";
import { useState } from "react";
import { Glyph } from "../projects/controls";
import Pressing from "./pressing";
import SessionPerson from "../session-person";
import { stamp } from "../projects/store";
import { story, sessionStamp, featureTitle } from "../../lib/session-story.mjs";
import { useDeck } from "../use-deck";

export default function StoryPlayer() {
  const [index, select] = useState(0);
  const [auditioned, markSelection] = useState(false);
  const mix = story[index];
  const player = useDeck(mix.url, mix.trim);
  const { playing, time, volume, setVolume } = player;
  const [previous, remember] = useState(0.85);
  function listen(i, at) {
    markSelection(true);
    if (index === i) {
      player.seek(at);
      player.play();
    } else {
      player.prepare(at, true);
      select(i);
    }
  }
  const playerSurface = (
    <section
      className="landing-player"
      aria-label={featureTitle + " by Michelangelo"}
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
            V{index + 1} / 04 {index === 3 ? " · Latest" : ""}
          </p>
          <h2>{featureTitle}</h2>
          <div className="landing-maker">
            <SessionPerson name="Michelangelo" />
          </div>
        </div>
      </div>
      <div className="landing-deck">
        <div className="landing-transport">
          <button
            type="button"
            disabled={!player.ready}
            aria-label={playing ? "Pause sample" : "Play sample"}
            onClick={() => {
              markSelection(true);
              player.toggle();
            }}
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
          </div>
          <audio {...player.props} muted={!volume} />
        </div>
        <div className="sample-level">
          <button
            type="button"
            aria-label={volume ? "Mute sample" : "Unmute sample"}
            onClick={() => {
              if (volume) remember(volume);
              setVolume(volume ? 0 : previous);
            }}
          >
            <Glyph name="sound" size={18} />
            {!volume && <i aria-hidden="true" />}
          </button>
          <input
            type="range"
            aria-label="Sample volume"
            aria-valuetext={Math.round(volume * 100) + " percent"}
            min={0}
            max={1}
            step=".01"
            value={volume}
            onChange={(e) => setVolume(+e.target.value)}
          />
          <span>{player.loading ? "Loading…" : sessionStamp(index)}</span>
          <time>0:{String(Math.floor(time)).padStart(2, "0")} / 0:20</time>
        </div>
        <div
          className="landing-mix-selector"
          role="group"
          aria-label="Choose a version"
        >
          {story.map((item, i) => (
            <button
              key={item.id}
              title={sessionStamp(i) + (i === 3 ? " · Latest" : "")}
              aria-pressed={index === i}
              onClick={() => {
                markSelection(true);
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
              {i === 3 && <i className="latest-dot" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <div className="album-comment" key={index} aria-live="polite">
          <div>
            <SessionPerson name={mix.guest} />{" "}
            <button
              type="button"
              className="feedback-jump"
              onClick={() => listen(index, mix.time)}
            >
              {stamp(mix.time)}
            </button>
            <small>{sessionStamp(index, true)}</small>
          </div>
          <p>{mix.idea}</p>
          <div className="producer-answer">
            <SessionPerson name="Michelangelo" />
            <p>{mix.reply}</p>
          </div>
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
    <>
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-pitch">
          <p className="landing-kicker">
            For independent producers &amp; artists
          </p>
          <h1 id="landing-title">
            Every version, <br />
            from first loop <br />
            to <span>final bounce.</span>
          </h1>
          <p className="landing-description">
            Turn a beat into a video for your next post. Share a private link
            for feedback and keep every version of the track together.
          </p>
          <div className="landing-actions">
            <a
              className="landing-primary"
              href={
                "/demo/listen?mix=" +
                (time || auditioned ? mix : story[3]).id +
                "&clip=1"
              }
            >
              Try the visualizer <span aria-hidden="true">↗</span>
            </a>
            <a className="demo-visit" href={projectPath}>
              Try the demo workspace <span aria-hidden="true">↗</span>
            </a>
            <p>No sign-up. Both demos reset when you reload.</p>
          </div>
        </div>
        <div className="landing-example">{playerSurface}</div>
      </section>
      <Pressing
        listen={listen}
        playing={playing}
        current={index}
        pause={player.pause}
      />
    </>
  );
}
