"use client";
import { useEffect, useRef, useState } from "react";
import { story } from "../../lib/session-story.mjs";
import { drawVisualizer } from "../../lib/visualizer-renderer.js";

export default function Pressing() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reel = useRef(null);
  useEffect(() => {
    const el = reel.current;
    const covers = [...el.querySelectorAll("canvas")];
    const reduce =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.motion === "reduce";
    let frame,
      last = -1000;
    function draw(now) {
      if (now - last > 85) {
        const time = now / 1000;
        covers.forEach((canvas, i) => {
          const loud = story[3].peaks[Math.floor(time * 8) % 160] || 0.5;
          drawVisualizer(canvas.getContext("2d"), {
            width: canvas.width,
            height: canvas.height,
            time,
            response: { bass: loud, mid: 0.55, treble: 0.24, attack: 0 },
            settings: {
              style: ["dyefront", "disc", "halation"][i],
              palette: ["ember", "fluoro", "sage"][i],
              edgeToEdge: true,
              title: "Melody to master",
              subtitle: "Michelangelo",
              showTitle: true,
              font: "bricolage",
            },
          });
        });
        last = now;
      }
      if (!reduce && !paused) frame = requestAnimationFrame(draw);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) draw(performance.now());
    });
    draw(0);
    cancelAnimationFrame(frame);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [paused]);
  const step = story[index];
  return (
    <>
      <section className="release-cut" id="the-session">
        <div>
          <p className="landing-kicker">01 / A week in the studio</p>
          <h2>
            Hear what
            <br />
            changed.
          </h2>
          <p>
            Four versions of one song, from Monday’s first idea to Friday’s
            master. Pick a day to follow the conversation.
          </p>
          <a href={"/demo/listen?mix=" + step.id}>Open this version →</a>
        </div>
        <div className="cut-history">
          <div className="cut-days">
            {story.map((mix, i) => (
              <button
                key={mix.id}
                onClick={() => setIndex(i)}
                aria-pressed={index === i}
              >
                <span>{mix.day.slice(0, 3)}</span>
                <i style={{ background: mix.color }} />
              </button>
            ))}
          </div>
          <div key={index} className="cut-sheets">
            <div>
              <small>
                0{index + 1} / {step.day}
              </small>
              <h3>{step.label}</h3>
              <b>{step.guest}</b>
              <p>{step.idea}</p>
              <hr />
              <b>Michelangelo</b>
              <p>{step.reply}</p>
            </div>
          </div>
        </div>
      </section>
      <section className="release-cut cut-video">
        <div ref={reel} className="clip-reel">
          {[0, 1, 2].map((i) => (
            <canvas aria-hidden="true" key={i} width="225" height="400" />
          ))}
        </div>
        <div>
          <p className="landing-kicker">02 / Visualizers</p>
          <h2>
            Give the song
            <br />a look.
          </h2>
          <p>
            Pick a stretch of your track, try a moving cover and download a
            video with the music built in.
          </p>
          <a href={"/demo/listen?mix=" + story[3].id + "&clip=1"}>
            Make a visualizer →
          </a>
          <button className="reel-stop" onClick={() => setPaused(!paused)}>
            {paused ? "Animate covers" : "Pause motion"}
          </button>
        </div>
      </section>
    </>
  );
}
