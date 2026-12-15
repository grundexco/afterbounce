import { isHostedMode } from "../../lib/supabase/config.js";
import { demoListeningPath } from "../../lib/demo-listening.js";
import SamplePlayer from "./sample-player";
import "./landing.css";

export default function Landing({ signedIn = false, returnTo = "/" }) {
  const hosted = isHostedMode();
  const room = demoListeningPath();
  return (
    <div className="landing">
      <header className="landing-header">
        <a href="/welcome" className="landing-brand" aria-label="Afterbounce home">
          afterbounce<span>.</span>
        </a>
        {signedIn || !hosted ? (
          <a href={signedIn ? "/" : "/?view=all"}>
            Open library <span aria-hidden="true">↗</span>
          </a>
        ) : (
          <a
            className="landing-signin"
            href={returnTo === "/" ? "/login" : "/login?next=" + encodeURIComponent(returnTo)}
          >
            Sign in <span aria-hidden="true">↗</span>
          </a>
        )}
      </header>
      <main id="main-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-pitch">
            <p className="landing-kicker">Mix review for producers</p>
            <h1 id="landing-title">
              One link.
              <br />
              Every mix<span>.</span>
            </h1>
            <p className="landing-description">
              Send one listening link. When you upload a revision, the link plays the latest mix and
              every note stays with the recording it came from.
            </p>
            <div className="landing-actions">
              <a className="landing-primary" href="/demo/listen">
                Compare two mixes <span aria-hidden="true">↗</span>
              </a>
              <p>No sign-in. Your demo notes stay in this browser.</p>
            </div>
          </div>
          <div className="landing-example">
            <SamplePlayer />
            {room && (
              <a className="landing-room" href="/demo/studio">
                Hear all four mixes in the listening room <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
        </section>
        <section className="landing-workflow" aria-label="How Afterbounce works">
          <div>
            <h2>Share once</h2>
            <p>Give collaborators one listening link that opens the latest mix.</p>
          </div>
          <div>
            <h2>Hear the exact spot</h2>
            <p>Open a note right where the listener heard something worth changing.</p>
          </div>
          <div>
            <h2>Post the next mix</h2>
            <p>Compare revisions and keep the original feedback in context.</p>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <span>Made for MIS325.</span>
        <a href="/demo/workspace">Explore demo workspace</a>
        <a href="/try">Open guest library</a>
      </footer>
    </div>
  );
}
