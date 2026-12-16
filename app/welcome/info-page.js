import { PublicHeader, PublicFooter } from "./public-shell";
import { story } from "../../lib/session-story.mjs";

const pages = {
  features: {
    label: "Features",
    title: "One home for your beats.",
    intro:
      "Organize a project, work out the next take and make a clip while the idea is fresh.",
    items: [
      [
        "Make a video from a track",
        "Choose a track and Afterbounce pairs it with a moving visual. Trim the section, switch the look, pick a color and download a video with the music already in it. Try portrait for Stories, square for a feed post or landscape for YouTube.",
        "Try the visualizer in the demo workspace",
        "/demo/listen?clip=1&mix=" + story[3].id,
      ],
      [
        "Get notes on the moment",
        "Send a private listening link. A collaborator can point to the second where the bass should come in. Reopen that moment on the mix they heard, make the change and send them back to the same link.",
        "Try a comment in the demo workspace",
        "/demo/listen?feedback=1&at=0&mix=" + story[2].id,
      ],
      [
        "Keep every version together",
        "Drop several beats into one project. Each becomes its own track. Add a new version when you revise one song, then pick the take that opens in your workspace. Keep track notes separate from listener comments.",
        "Explore the demo workspace",
        "/demo/listen",
      ],
    ],
  },
  pricing: {
    label: "Pricing",
    title: "Start for free.",
    intro:
      "Guest access and accounts are free today. Pro and Unlimited are ideas for future plans. There’s no checkout or subscription.",
    items: [
      [
        "Guest · $0",
        "Explore sample projects, add beats and download videos. A guest session resets on reload. A free account keeps your music and lets you share listening links. Account uploads are limited to 50 MB and ten minutes per file.",
      ],
      [
        "Pro · Concept",
        "For producers who post regularly. This could add larger uploads, saved visual styles and a history of video exports across devices.",
      ],
      [
        "Unlimited · Concept",
        "For artists and producers working together across releases. Imagine shared project libraries, team permissions and batch exports for several social formats.",
      ],
    ],
  },
  about: {
    label: "About",
    title: "Made for the time between releases.",
    intro:
      "Afterbounce started with a familiar problem. Finishing a beat still left a whole video to make.",
    items: [
      [
        "From the producer’s chair",
        "I built Afterbounce after a few years of producing music independently. I wanted to share music regularly without opening a video editor after every session.",
      ],
      [
        "The part I wanted to keep",
        "A friend hears a rough mix and knows exactly where the drums should come in. A week and three bounces later, which version were they listening to? I wanted to keep that moment easy to find.",
      ],
      [
        "More time for the next idea",
        "I wanted the conversation to stay with the music and a way to turn a few bars into a video while the idea was still fresh. That’s the reason for Afterbounce.",
      ],
    ],
  },
  terms: {
    label: "Terms of use",
    title: "Sharing your work.",
    intro:
      "These terms cover guest sessions, accounts, uploaded music, listening links and video exports.",
    items: [
      [
        "Your music and artwork",
        "Only upload recordings, samples and images you have the right to use. Get permission from collaborators before you share their work. You keep ownership of your work. You give Afterbounce permission to store, process and play it as needed to provide the features you choose.",
      ],
      [
        "Links and downloads",
        "Anyone with an enabled link can forward it. Check the audience and download permissions before you send it. Turning off a link stops future access through that link and cannot recall copies people already saved.",
      ],
      [
        "Listening and feedback",
        "Use the name you want the producer to see. Keep comments constructive. Respect private recordings and do not redistribute another person’s work without permission.",
      ],
      [
        "Your copies",
        "Keep the originals of your recordings and download finished videos you want to keep. Demo projects are temporary. Browsers and devices differ in export support. Demo collaborators and conversations are fictional.",
      ],
      [
        "Responsible use",
        "Use only accounts and links you’re authorized to access. Do not interfere with other people’s projects or use the service to host illegal material.",
        "Read about privacy",
        "/privacy",
      ],
    ],
  },
  privacy: {
    label: "Privacy",
    title: "Who can hear what.",
    intro:
      "A new project starts private. You decide which links to enable and whether your artist profile is public.",
    items: [
      [
        "Guest sessions",
        "The demo workspace processes added audio in the current page. Guest files, notes and changes disappear on reset, reload or exit. Video rendering happens on your device. A downloaded video stays there. The older guest library and profile preview can store data in your browser.",
      ],
      [
        "Accounts and projects",
        "Signed-in projects, tracks, versions, metadata and listener comments use online account storage. Project covers and private project and track notes in this workspace stay on the current browser. Optional phone and backup email details stay in the current tab and do not change sign-in or recovery. Keep your device access private.",
      ],
      [
        "Listening links",
        "General links can be forwarded. Selected version links can expire or require a passphrase or verified email. Reviewers see the shared discussion. Engineers can also download. Turning off a link does not remove copies already downloaded or stop buffered audio. Previously issued media URLs can work briefly.",
      ],
      [
        "Selected link activity",
        "The link owner sees approximate play and listening session counts, plus recent play and passphrase events. Afterbounce stores the grant, a salted digest of any invited email and a derived passphrase hash. Link activity does not record listener IP addresses or build personal profiles. Turning off the selected link removes the grant.",
      ],
      [
        "Names and public profiles",
        "Comments include the name entered by the listener. Anyone viewing the shared conversation may see it. Publishing an artist profile makes its displayed profile information available at its address.",
      ],
      [
        "Your choices",
        "You can disable a link, change profile visibility, sign out or clear browser data. Clearing local data does not erase projects stored in an online account.",
        "How browser storage works",
        "/cookies",
      ],
    ],
  },
  cookies: {
    label: "Cookies",
    title: "What this browser remembers.",
    intro:
      "Afterbounce uses cookies for account sessions and browser storage for preferences and local work.",
    items: [
      [
        "Sign-in cookies",
        "The account service uses cookies to keep a session available while you move between pages. Sign out when you finish on a shared computer. An unlocked listening link uses a separate HttpOnly cookie for up to six hours. Blocking cookies may prevent access.",
      ],
      [
        "Preferences and local work",
        "Appearance preferences, local artwork, private notes, the older guest library and artist previews can use browser storage. Removing site data can permanently remove these local copies and drafts saved by earlier versions.",
      ],
      [
        "Temporary work",
        "The demo workspace keeps added files and feedback in memory. Download any video you want to keep before you reload or leave. Clearing cookies is unnecessary to reset the demo.",
      ],
      [
        "Managing site data",
        "Your browser’s privacy settings let you remove site data or restrict cookies. Save the local work you need before using those controls.",
        "Read about privacy",
        "/privacy",
      ],
    ],
  },
  contact: {
    label: "Contact us",
    title: "Get in touch.",
    intro:
      "Have feedback on a track, a link or an export? Include the browser you used and what you expected to happen.",
    items: [
      [
        "Report a problem or suggest a feature",
        "The project’s issue tracker is public. Anyone can read what you post. Leave out contact details, passwords, listening links and unreleased music.",
        "Open Afterbounce issues on GitHub",
        "https://github.com/grundexco/afterbounce/issues",
      ],
      [
        "Looking for help?",
        "Learn how to share a song, add another version or turn part of a track into a video.",
        "Explore the features",
        "/features",
      ],
    ],
  },
};
export default function InfoPage({ name }) {
  const p = pages[name];
  return (
    <div className="landing record-shop">
      <PublicHeader current={name} />
      <main className="info-page" data-page={name} id="main-content">
        <div>
          <p className="landing-kicker">{p.label}</p>
          <h1>{p.title}</h1>
          <p>{p.intro}</p>
        </div>
        <div>
          {p.items.map(([title, body, cta, path], index) => (
            <section key={title}>
              <small>0{index + 1}</small>
              <h2>{title}</h2>
              <p>{body}</p>
              {cta && <a href={path}>{cta} →</a>}
            </section>
          ))}
          {name === "terms" && (
            <a href="/video-licenses.txt">Video encoder licenses</a>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
