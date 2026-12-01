"use client";
import { useEffect, useRef, useState } from "react";
const takes = [
  { name: "First mix", path: "original", detail: "Keys and pocket drums" },
  {
    name: "Bass lift",
    path: "revision",
    detail: "Stronger bass and a hat fill",
  },
];
export default function DemoPlayer({ waves }) {
  const [selected, setSelected] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const players = useRef([]);
  const selection = useRef(0);
  useEffect(() => {
    const pause = () => {
      if (document.hidden) players.current.forEach((el) => el?.pause());
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  async function compare(index) {
    if (index === selection.current) return;
    const current = players.current[selection.current],
      next = players.current[index];
    const resume = !current.paused;
    current.pause();
    selection.current = index;
    setSelected(index);
    setError("");
    next.currentTime = current.ended ? 0 : current.currentTime;
    next.volume = current.volume;
    next.muted = current.muted;
    if (resume) {
      try {
        await next.play();
      } catch {
        if (selection.current === index)
          setError("Press play to hear this mix.");
      }
    }
  }
  return (
    <section aria-label="Compare demo mixes" className="demo-player">
      <h2>Compare the mixes</h2>
      <p>Press play, then switch takes to hear the change at the same bar.</p>
      <div className="demo-takes">
        {takes.map((take, i) => (
          <button
            type="button"
            key={take.path}
            className="demo-take"
            aria-pressed={selected === i}
            onClick={() => compare(i)}
          >
            <span className="demo-take-number">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="demo-take-name">
              <strong>{take.name}</strong>
              <small>{take.detail}</small>
            </span>
            <span className="demo-wave" aria-hidden="true">
              {waves[i].map((value, j) => (
                <i
                  key={j}
                  className={j < progress * 100 ? "heard" : ""}
                  style={{ height: Math.max(5, value) + "%" }}
                />
              ))}
            </span>
          </button>
        ))}
      </div>
      {takes.map((take, i) => (
        <audio
          key={take.path}
          controls
          hidden={i !== selected}
          aria-label={take.name + " player"}
          ref={(el) => {
            players.current[i] = el;
          }}
          src={"/demo/audio/" + take.path}
          preload="auto"
          onTimeUpdate={(e) => {
            if (i === selection.current && e.currentTarget.duration)
              setProgress(
                e.currentTarget.currentTime / e.currentTarget.duration,
              );
          }}
          onError={() =>
            setError("Could not load demo audio. Reload to try again.")
          }
        />
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
