"use client";

import { useEffect, useRef, useState } from "react";
import { artistSampleUrl, demoWaveform } from "../../lib/demo-master.mjs";
import { createMixComparison } from "../../lib/mix-comparison.mjs";
import overviews from "../lab/sample-overviews.json";

const length = demoWaveform.duration;

const mixes = {
  a: {
    id: "arrangement",
    label: "Drum arrangement",
    duration: length,
    url: artistSampleUrl(false),
    peaks: overviews.original.peaks,
  },
  b: {
    id: "master",
    label: "Final master",
    duration: length,
    url: artistSampleUrl(true),
    peaks: demoWaveform.peaks,
  },
};

const clock = (seconds) => "0:" + String(Math.floor(seconds)).padStart(2, "0");
const barsFor = (mix) => mix.peaks.filter((_, index) => index % 3 === 0);
const waveforms = { a: barsFor(mixes.a), b: barsFor(mixes.b) };
const initialState = { side: "b", time: 0, playing: false, loading: false, message: "" };

export default function SamplePlayer({ appearance = "vinyl" }) {
  const audio = useRef(null);
  const player = useRef(null);
  const [state, setState] = useState(null);

  useEffect(() => {
    const comparison = createMixComparison(audio.current, { ...mixes, onChange: setState });
    comparison.switchTo("b");
    player.current = comparison;
    return () => {
      comparison.dispose();
      player.current = null;
    };
  }, []);

  const { side, time, playing, loading, message } = state ?? initialState;
  const bars = waveforms[side];

  return (
    <section className="landing-player" data-mix={side} aria-label="Compare two sample mixes">
      {appearance === "vinyl" ? (
        <div className="landing-sleeve">
          <div
            className="landing-turntable"
            aria-hidden="true"
            style={{ "--turn": (time / length) * 420 + "deg" }}
          >
            <div className="landing-disc">
              <div className="landing-disc-label">
                <span>AB</span>
              </div>
            </div>
          </div>
          <div className="landing-track">
            <p>Listening demo</p>
            <h2>
              Melody
              <br />
              to master
            </h2>
            <span>Michelangelo</span>
          </div>
        </div>
      ) : (
        <div className="landing-track-compact">
          <h2>Melody to master</h2>
          <p>Michelangelo</p>
        </div>
      )}
      <div className="landing-deck">
        <div className="landing-mix-selector" role="group" aria-label="Sample mix">
          {Object.entries(mixes).map(([key, mix]) => (
            <button
              key={key}
              type="button"
              disabled={!state}
              aria-pressed={side === key}
              onClick={() => player.current?.switchTo(key)}
            >
              <span className="landing-mix-letter" aria-hidden="true">
                {key.toUpperCase()}
              </span>
              <span>{mix.label}</span>
            </button>
          ))}
        </div>
        <div className="landing-transport">
          <button
            type="button"
            disabled={!state}
            onClick={() => player.current?.togglePlay()}
            aria-label={playing ? "Pause sample" : "Play sample"}
          >
            <span className={playing ? "landing-pause" : "landing-play"} aria-hidden="true" />
          </button>
          <div className="landing-progress">
            <div className="landing-bars" aria-hidden="true">
              {bars.map((peak, index) => (
                <i
                  key={index}
                  data-played={index / bars.length < time / length}
                  style={{ "--peak-height": peak ** 3 }}
                />
              ))}
            </div>
            <input
              type="range"
              min="0"
              max={length}
              step="0.05"
              value={time}
              disabled={!state}
              aria-label="Sample position"
              aria-valuetext={clock(time) + " of " + clock(length)}
              onChange={(event) => player.current?.seek(Number(event.target.value))}
            />
            <div className="landing-time">
              <span>{loading ? "Loading audio…" : "Switch mixes at the same spot"}</span>
              <span>
                {clock(time)} / {clock(length)}
              </span>
            </div>
          </div>
          <audio ref={audio} preload="none" />
        </div>
        {message && (
          <p className="landing-audio-error" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
