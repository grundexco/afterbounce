import { isHostedMode } from "../../lib/supabase/config.js";
import StoryPlayer from "./story-player";
import { PublicHeader, PublicFooter } from "./public-shell";

export default function Landing({ signedIn = false, returnTo = "/" }) {
  const app =
    signedIn || !isHostedMode()
      ? "/"
      : returnTo === "/"
        ? "/enter"
        : "/enter?next=" + encodeURIComponent(returnTo);
  return (
    <div className="landing record-shop">
      <PublicHeader app={app} signedIn={signedIn} />
      <main id="main-content">
        <StoryPlayer />
        <section className="last-call">
          <p className="landing-kicker">Your beat library</p>
          <h2>
            What’s sitting on
            <br /> your hard drive?
          </h2>
          <p>
            Bring your beats into projects. Keep the takes you want to compare,
            then send the one you’re ready to share.
          </p>
          <a
            className="landing-primary"
            href={signedIn ? "/" : "/login?mode=register"}
          >
            {signedIn ? "Open projects" : "Create an account"}{" "}
            <span aria-hidden="true">↗</span>
          </a>
          {!signedIn && (
            <div className="last-access">
              <a href="/login">Sign in</a>
              <a href="/try/projects">Try your own audio as a guest</a>
            </div>
          )}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
