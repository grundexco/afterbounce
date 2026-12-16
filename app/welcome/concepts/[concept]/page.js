import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { isHostedMode } from "../../../../lib/supabase/config.js";
import SamplePlayer from "../../sample-player";
import "../../landing.css";
import "./concepts.css";

const serif = localFont({
  src: "../../../fonts/titles/bodoni.woff2",
  display: "swap",
  variable: "--concept-serif",
});
const condensed = localFont({
  src: "../../../fonts/titles/barlow-semi-condensed.woff2",
  display: "swap",
  variable: "--concept-condensed",
});

const concepts = [
  { slug: "press-sheet", name: "Press Sheet", View: PressSheet, font: serif.variable },
  { slug: "control-room", name: "Control Room", View: ControlRoom, font: condensed.variable },
  { slug: "after-hours", name: "After Hours", View: AfterHours, font: "" },
];

const workspacePath = "/demo/workspace";
const listenPath = "/demo/studio";

export const dynamicParams = false;

export function generateStaticParams() {
  return concepts.map(({ slug }) => ({ concept: slug }));
}

export async function generateMetadata({ params }) {
  const { concept } = await params;
  const design = concepts.find(({ slug }) => slug === concept);
  return {
    title: design ? design.name + " · Afterbounce" : "Afterbounce",
    robots: { index: false, follow: false },
  };
}

function ArrowLink({ href, children, className = "concept-link" }) {
  return (
    <a className={className} href={href}>
      {children} <span aria-hidden="true">↗</span>
    </a>
  );
}

function PressSheet() {
  return (
    <>
      <section className="press-layout" aria-labelledby="concept-title">
        <div className="press-pitch">
          <p className="concept-kicker">Independent music · Mix review</p>
          <h1 id="concept-title">Good mixes <em>take a few plays.</em></h1>
          <p className="concept-description">
            Send one listening link for the whole track. Every new bounce goes to the same place,
            and each timestamped note stays with its mix.
          </p>
          <ArrowLink className="concept-action" href={workspacePath}>Try the demo workspace</ArrowLink>
        </div>
        <div className="press-deck">
          <SamplePlayer appearance="compact" />
          <ArrowLink href={listenPath}>Hear all four mixes</ArrowLink>
        </div>
        <div className="press-image" aria-hidden="true" />
      </section>
      <section className="press-notes" aria-label="How it works">
        <h2>From first bounce<br />to final master.</h2>
        <p><strong>Share once.</strong> The same link opens the latest mix.</p>
        <p><strong>Hear the exact spot.</strong> Feedback jumps right to the timestamp.</p>
        <p><strong>Post the revision.</strong> Earlier feedback stays with its original mix.</p>
      </section>
    </>
  );
}

function ControlRoom() {
  return (
    <>
      <section className="control-stage" aria-labelledby="concept-title">
        <div className="control-intro">
          <div>
            <p className="concept-kicker">Mix review for producers</p>
            <h1 id="concept-title">Hear what<br /><em>changed.</em></h1>
          </div>
          <div className="control-summary">
            <p className="concept-description">
              Share the latest mix, get notes at the exact moment, and compare bounces without
              losing your place.
            </p>
            <ArrowLink className="concept-action" href={workspacePath}>Try the demo workspace</ArrowLink>
          </div>
        </div>
        <div className="control-deck">
          <SamplePlayer appearance="compact" />
          <div className="control-caption">
            <ArrowLink href={listenPath}>Hear all four mixes</ArrowLink>
          </div>
        </div>
      </section>
      <section className="control-notes" aria-label="How it works">
        <p><strong>One listening link</strong> Send it once. It follows the latest mix.</p>
        <p><strong>Timestamped feedback</strong> Open each note at the part it’s about.</p>
        <p><strong>Revision history</strong> Return to any earlier mix and its notes.</p>
      </section>
    </>
  );
}

function AfterHours() {
  return (
    <>
      <section className="hours-stage" aria-labelledby="concept-title">
        <div className="hours-art" aria-hidden="true" />
        <div className="hours-copy">
          <p className="concept-kicker">Mix review for producers</p>
          <h1 id="concept-title">Let the track<br /> <em>do the talking.</em></h1>
          <p className="concept-description">
            Keep every bounce and every timestamped note together behind one listening link.
          </p>
          <a className="concept-action" href="#listening-demo">
            Hear the difference <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>
      <section className="hours-listening" aria-label="Listening demo" id="listening-demo">
        <SamplePlayer appearance="compact" />
        <div className="hours-next">
          <h2>Ready to share a mix?</h2>
          <p>Walk through a project from the first bounce to its final revision.</p>
          <ArrowLink className="concept-action" href={workspacePath}>Try the demo workspace</ArrowLink>
          <ArrowLink href={listenPath}>Hear all four mixes</ArrowLink>
        </div>
      </section>
    </>
  );
}

export default async function ConceptPage({ params }) {
  const { concept } = await params;
  const design = concepts.find(({ slug }) => slug === concept);
  if (!design) notFound();
  const { View } = design;
  const hosted = isHostedMode();

  return (
    <div className={["landing", "concept", design.font].filter(Boolean).join(" ")} data-concept={concept}>
      <header className="concept-header">
        <div className="concept-header-inner">
          <a href="/welcome" className="landing-brand" aria-label="Afterbounce home">
            afterbounce<span>.</span>
          </a>
          <nav className="concept-nav" aria-label="Homepage designs">
            {concepts.map(({ slug, name }) => (
              <a key={slug} href={"/welcome/concepts/" + slug} aria-current={slug === concept ? "page" : undefined}>
                {name}
              </a>
            ))}
          </nav>
          <ArrowLink className="concept-signin" href={hosted ? "/login" : "/?view=all"}>
            {hosted ? "Sign in" : "Open library"}
          </ArrowLink>
        </div>
      </header>
      <main id="main-content" className="concept-main">
        <View />
      </main>
      <footer className="landing-footer">Made for MIS325.</footer>
    </div>
  );
}
