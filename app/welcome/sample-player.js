"use client";

import { useRef, useState } from "react";
import { artistSampleUrl, demoWaveform } from "../../lib/demo-master.mjs";

const length = demoWaveform.duration;
const clock = (seconds) => "0:" + String(Math.floor(seconds)).padStart(2, "0");
const bars = demoWaveform.peaks.filter((_, index) => index % 2 === 0);

export default function SamplePlayer() {
  const player = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);

  async function toggle() {
    const audio = player.current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (audio.ended) audio.currentTime = 0;
    setError(false);
    if (audio.error) audio.load();
    try {
      await audio.play();
    } catch (cause) {
      if (cause.name !== "AbortError") setError(true);
    }
  }

  return (
    <section className="landing-player" aria-label="Listen to the sample track">
      <div className="landing-sleeve">
        <div className="landing-disc" aria-hidden="true" />
        <div className="landing-track">
          <p>Sample project</p>
          <h2>
            Melody
            <br />
            to master
          </h2>
          <span>Michelangelo</span>
        </div>
      </div>
      <div className="landing-transport">
        <button type="button" onClick={toggle} aria-label={playing ? "Pause sample" : "Play sample"}>
          {playing ? (
            <span className="landing-pause" aria-hidden="true" />
          ) : (
            <span className="landing-play" aria-hidden="true" />
          )}
        </button>
        <div className="landing-progress">
          <div className="landing-bars" aria-hidden="true">
            {bars.map((peak, index) => (
              <i
                key={index}
                data-played={index / bars.length < time / length}
                style={{ height: 7 + Math.max(0, peak - 0.5) * 58 + "px" }}
              />
            ))}
          </div>
          <input
            type="range"
            min="0"
            max={length}
            step="0.05"
            value={time}
            aria-label="Sample position"
            aria-valuetext={clock(time) + " of " + clock(length)}
            disabled={!ready}
            onChange={(event) => {
              const target = Number(event.target.value);
              player.current.currentTime = target;
              setTime(target);
            }}
          />
          <div className="landing-time">
            <span>Final master</span>
            <span>
              {clock(time)} / {clock(length)}
            </span>
          </div>
        </div>
        <audio
          ref={player}
          src={artistSampleUrl(true)}
          preload="none"
          onLoadedMetadata={() => setReady(true)}
          onTimeUpdate={(event) => setTime(Math.min(length, event.currentTarget.currentTime))}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => {
            setPlaying(false);
            setReady(false);
            setError(true);
          }}
        />
      </div>
      {error && (
        <p className="landing-audio-error" role="status">
          The sample couldn’t play. Press play to retry.
        </p>
      )}
    </section>
  );
}
