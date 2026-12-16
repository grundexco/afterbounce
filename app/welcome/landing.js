import { isHostedMode } from "../../lib/supabase/config.js";
import StoryPlayer from "./story-player";
import Pressing from "./pressing";
import "./landing.css";
import "./release.css";

export default function Landing({ signedIn = false, returnTo = "/" }) {
  const app =
    signedIn || !isHostedMode()
      ? "/"
      : returnTo === "/"
        ? "/login"
        : "/login?next=" + encodeURIComponent(returnTo);
  return (
    <div className="landing record-shop">
      <header className="landing-header">
        <a
          href="/welcome"
          className="landing-brand"
          aria-label="Afterbounce home"
        >
          afterbounce<span>.</span>
        </a>
        <nav aria-label="Main">
          <a href="#the-session">How it works</a>
          <a className="landing-signin" href={app}>
            {signedIn ? "Open projects" : "Enter app"}{" "}
            <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>
      <main id="main-content">
        <StoryPlayer />
        <Pressing />
        <section className="last-call">
          <p className="landing-kicker">Afterbounce</p>
          <h2>
            What are you
            <br />
            working on?
          </h2>
          <a className="landing-primary" href={app}>
            {signedIn ? "Your projects" : "Sign in"}{" "}
            <span aria-hidden="true">↗</span>
          </a>
          <a className="guest-start" href="/try/projects">
            Use your own audio as a guest →
          </a>
        </section>
      </main>
      <footer className="landing-footer">
        <span>Made for MIS325.</span>
        <details>
          <summary>Privacy & cookies</summary>
          <p>
            Demo files and comments reset when you reload. Signed-in projects
            are stored online. A link you enable lets anyone with it listen
            until you turn it off. Cookies keep you signed in.
          </p>
        </details>
        <details>
          <summary>Terms of use</summary>
          <p>
            Only upload music and images you have permission to use. Ask before
            sharing someone’s work or posting a clip. Keep private links with
            the people you trust.
          </p>
        </details>
      </footer>
    </div>
  );
}
