import { PublicHeader, PublicFooter } from "./public-shell";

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
        "Try the visualizer",
        "/demo/listen?clip=1",
      ],
      [
        "Get notes on the moment",
        "Send a private listening link. A collaborator can point to the second where the bass should come in. Reopen that moment on the mix they heard, make the change and send them back to the same link.",
        "See a feedback session",
        "/welcome#the-session",
      ],
      [
        "Keep every version together",
        "Drop several beats into one project. Each becomes its own track. Add a new version when you revise one song, then pick the take that opens in your workspace. Keep track notes separate from listener comments.",
        "Explore the demo projects",
        "/demo/listen",
      ],
    ],
  },
  pricing: {
    label: "Pricing",
    title: "Start for free.",
    intro:
      "Explore the demo or keep your music in a free account. No card required.",
    items: [
      [
        "Guest  ·  $0",
        "Try the sample albums or drop in your own audio. Compare takes, leave a comment and export a clip. Files and comments disappear when you leave or reload.",
        "Open the guest workspace",
        "/demo/listen",
      ],
      [
        "Free account  ·  $0",
        "Keep your audio, projects, versions and comments across visits. Share a track or a listen-only project, choose permissions and turn links off. The current upload limit is 50 MB and ten minutes per audio file.",
        "Create an account",
        "/login?mode=register",
      ],
      [
        "Studio  ·  Concept",
        "More storage and a longer video history are ideas for a future plan. There’s no paid subscription or checkout today.",
      ],
    ],
  },
  about: {
    label: "About",
    title: "Made for the time between releases.",
    intro:
      "Producers make more music than they post. A half-finished song can be worth sharing long before the master is ready.",
    items: [
      [
        "A place for work in progress",
        "An album can start with a folder full of loops. Keep the songs together, add takes as they change and revisit the version that got everyone’s attention.",
      ],
      [
        "Make the next post easier",
        "Pick a few bars and give them a visual. The preview, trim controls and export live next to the track, so you can share an idea while you’re still working on it.",
      ],
      [
        "Bring people into the process",
        "A friend can hear a private version, leave a note and follow the change you made. You control the links and whether your artist profile is public.",
        "See the features",
        "/features",
      ],
    ],
  },
  terms: {
    label: "Terms of use",
    title: "Sharing your work.",
    intro:
      "These guidelines cover using the Afterbounce project demo, uploading music and sharing links.",
    items: [
      [
        "Your music and artwork",
        "Only upload recordings, samples and images you have the right to use. Get permission from collaborators before you share their work. You keep ownership of your work.",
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
        "Keep the originals of your recordings and download finished videos you want to keep. Guest sessions are temporary. Exports depend on your browser and device.",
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
        "The demo workspace processes added audio in the current page. Guest files, notes and changes disappear on reset, reload or exit. A video downloaded to your device stays there. The older guest library and profile preview can store data in your browser.",
      ],
      [
        "Accounts and projects",
        "Signed-in projects, tracks, versions, metadata and listener comments use online account storage. Project covers and private project and track notes in this workspace stay on the current browser. Optional phone and backup email details stay in the current tab and do not change sign-in or recovery. Keep your device access private.",
      ],
      [
        "Listening links",
        "Anyone with a working link can listen and may forward it. A project link is listen-only. A track link can include earlier versions and feedback. The owner can control comments and downloads and turn off links.",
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
        "The account service uses cookies to keep a session available while you move between pages. Sign out when you finish on a shared computer. Blocking these cookies may prevent account access.",
      ],
      [
        "Preferences and local work",
        "Appearance preferences, local artwork, private notes, the older guest library and artist previews can use browser storage. Removing site data can permanently remove these local copies.",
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
        "contact@afterbounce.example",
        "This is a demonstration address. The inbox is not monitored. Keep passwords, private links and unreleased recordings out of support messages.",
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
      <main className="info-page" id="main-content">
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
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
