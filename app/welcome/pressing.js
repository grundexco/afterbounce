"use client";
import { useEffect, useRef } from "react";
import SessionPerson from "../session-person";
import { story, featureTitle } from "../../lib/session-story.mjs";
import { drawVisualizer } from "../../lib/visualizer-renderer.js";

export default function Pressing({ listen, playing, current, pause }) {
  const reel = useRef(null);
  useEffect(() => {
    const el = reel.current;
    const covers = [...el.querySelectorAll("canvas")];
    const reduce =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.motion === "reduce";
    let frame,
      started,
      last = -1000;
    function draw(now) {
      if (now - last > 85) {
        const time = started == null ? 0 : (now - started) / 1000;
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
      if (!reduce && started != null && now - started < 4200)
        frame = requestAnimationFrame(draw);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && !reduce) {
        started ??= performance.now();
        if (performance.now() - started < 4200)
          frame = requestAnimationFrame(draw);
      }
    });
    draw(0);
    cancelAnimationFrame(frame);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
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
            Open the demo editor →
          </a>
        </div>
      </section>
      <section className="release-cut feedback-cut" id="the-session">
        <div>
          <p className="landing-kicker">02 / Feedback</p>
          <h2>
            Leave a note.
            <br />
            Reply with a mix.
          </h2>
          <p>
            Share one listening link. Your collaborators can pin a thought to
            the exact beat. Upload your next mix and they can hear what changed
            on the same link.
          </p>
          <a href={"/demo/listen?mix=" + story[2].id + "&at=0&feedback=1"}>
            Try feedback in the demo workspace →
          </a>
        </div>
        <div
          className="exchange"
          aria-label="Side Street intro comparison"
          role="group"
        >
          <div className="exchange-title">
            <b>Side Street</b>
            <span>Intro · 0:00</span>
          </div>
          {[2, 3].map((i) => {
            const version = story[i],
              active = playing && current === i,
              label = i === 2 ? "V3 · Drums" : "V4 · Master";
            return (
              <div
                className="exchange-turn"
                key={version.id}
                style={{ "--version": version.color }}
              >
                <SessionPerson name={i === 2 ? "June Park" : "Michelangelo"} />
                <p>
                  {i === 2
                    ? "What if the drums crept in over the first few seconds?"
                    : "Just uploaded V4. Listen to how it opens now."}
                </p>
                <button
                  type="button"
                  onClick={() => (active ? pause() : listen(i, 0))}
                  aria-label={
                    active ? "Pause " + label : "Play " + label + " from the start"
                  }
                  data-active={active}
                >
                  <span
                    aria-hidden="true"
                    className={active ? "landing-pause" : "landing-play"}
                  />
                  <b>{label}</b>
                  <span className="reply-wave" aria-hidden="true">
                    {version.peaks.slice(0, 40).map((v, j) => (
                      <i
                        key={j}
                        style={{
                          height:
                            6 + (94 * v) / Math.max(...version.peaks) + "%",
                        }}
                      />
                    ))}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
