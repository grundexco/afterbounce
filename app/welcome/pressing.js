"use client";
import { useEffect, useRef, useState } from "react";
import SessionPerson from "../session-person";
import { stamp } from "../projects/store";
import { story, sessionStamp, featureTitle } from "../../lib/session-story.mjs";
import { drawVisualizer } from "../../lib/visualizer-renderer.js";

export default function Pressing({ listen, playing, current, pause }) {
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
              title: featureTitle,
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
  const follow = index === story.length - 1 ? 0 : index + 1;
  const [show, setShow] = useState(false);
  const feedback = useRef(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShow(true);
          observer.disconnect();
        }
      },
      { threshold: 0.18 },
    );
    observer.observe(feedback.current);
    return () => observer.disconnect();
  }, []);
  const audition = (i) => {
    if (playing && i === current) pause();
    else listen(i, step.time);
  };

  return (
    <>
      <section className="release-cut cut-video">
        <div ref={reel} className="clip-reel">
          {[0, 1, 2].map((i) => (
            <canvas aria-hidden="true" key={i} width="225" height="400" />
          ))}
        </div>
        <div>
          <p className="landing-kicker">01 / Visualizers</p>
          <h2>
            A video for
            <br /> every beat.
          </h2>
          <p>
            Pick a section and see it move with the music. Choose a look and
            download a clip for YouTube, TikTok or Instagram.
          </p>
          <a href={"/demo/listen?mix=" + story[3].id + "&clip=1"}>
            Open the video editor →
          </a>
          <button className="reel-stop" onClick={() => setPaused(!paused)}>
            {paused ? "Animate covers" : "Pause motion"}
          </button>
        </div>
      </section>
      <section
        className="release-cut feedback-cut"
        id="the-session"
        ref={feedback}
        data-show={show}
      >
        <div>
          <p className="landing-kicker">02 / Feedback</p>
          <h2>
            Leave a note.
            <br />
            Hear the change.
          </h2>
          <p>
            Send one link to your collaborators. They can comment on the moment
            they mean. Play the same few seconds on the next version to hear the
            difference.
          </p>
          <div className="cue-actions">
            <button onClick={() => audition(index)}>
              {playing && current === index ? "Pause" : "Play"}{" "}
              {step.label.toLowerCase()} · {stamp(step.time)}
            </button>
            <button onClick={() => audition(follow)}>
              {playing && current === follow
                ? "Pause"
                : follow === 0
                  ? "Compare"
                  : "Hear"}{" "}
              {story[follow].label.toLowerCase()}
            </button>
          </div>
        </div>
        <div className="cut-history">
          <div className="cut-days" role="group" aria-label="Feedback by day">
            {story.map((mix, i) => (
              <button
                key={mix.id}
                onClick={() => {
                  setIndex(i);
                  if (playing) pause();
                }}
                aria-pressed={index === i}
              >
                <span>
                  {mix.day.slice(0, 3)} {7 + [0, 1, 3, 4][i]}
                </span>
                <i style={{ background: mix.color }} />
              </button>
            ))}
          </div>
          <div key={index} className="cut-sheets">
            <div>
              <small>
                Version 0{index + 1} · {sessionStamp(index)}
              </small>
              <h3>{step.label}</h3>
              <SessionPerson name={step.guest} />{" "}
              <button
                type="button"
                className="feedback-jump"
                onClick={() => listen(index, step.time)}
              >
                {stamp(step.time)}
              </button>
              <p>{step.idea}</p>
              <hr />
              <SessionPerson name="Michelangelo" />
              <p>{step.reply}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
