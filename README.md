# Afterbounce

**Every version, from first loop to final bounce.**

[![Checks](https://github.com/grundexco/afterbounce/actions/workflows/check.yml/badge.svg)](https://github.com/grundexco/afterbounce/actions/workflows/check.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Open the app](https://afterbounce.vercel.app/) · [Try the demo workspace](https://afterbounce.vercel.app/demo/listen) · [Try the visualizer](https://afterbounce.vercel.app/demo/listen?clip=1)

![The demo workspace: one track, four versions, from melody to final master](docs/images/demo-workspace.png)

Afterbounce is a web app for music producers. It keeps every version of a beat together, pins feedback to the exact second it's about, and lets you share a track with one link instead of a folder of exports.

## Why I built it

I've been sending beats to artists and other producers for years, mostly as Dropbox links. Sending the link was never the hard part. The hard part was coming back to a song a week later and trying to work out which bounce someone meant when they texted "the drums are too loud."

So I built the thing I wanted: one place per track that holds every version, notes that remember which mix and which moment they were left on, and a single link that always plays the latest mix.

## Try it in a minute

No account needed. Everything you do in the demo stays in your browser and resets when you reload.

1. Open the [demo workspace](https://afterbounce.vercel.app/demo/listen), then **After Hours → Side Street**.
2. Click through **Melody → Bass & percussion → Drum arrangement → Final master**. Same track, four versions.
3. Pause somewhere and leave a note. It's saved to that version at that time.
4. Choose **Make a visualizer**, pick a few bars and a look, and export a short video.

## What it does

**Versions stay together.** Upload a new mix and it becomes the current version. Earlier mixes, their notes and any videos made from them stay on the same track. You can mark the mix you want to keep with **Approve this mix**.

**Feedback lands on the beat.** A note stores the text, the playback time and the exact mix it was left on. When I open a note from an older mix, **Hear latest at** plays the same passage in the newest one, so I can check whether the change actually landed.

**Compare without fooling yourself.** **Compare mixes** switches between two versions at the same playback position. **Match levels** turns down the louder one, so I'm less likely to pick a mix just because it's louder.

**One link, private by default.** Account tracks and projects start private. Sharing only happens when you create a link, and you can turn it off. The link always opens the latest mix, so the artist never needs a new URL after a revision.

**A video for every beat.** I make a lot more music than I release. The visualizer turns a few bars of any version into a short clip for YouTube, TikTok or Instagram. Rendering happens in your browser.

## How I approached it

I started from the apps I already use. [untitled] shaped how the workspace organizes unfinished music. Spotify shaped browsing and playback: you should be able to find a track and press play. SoundCloud's timestamped comments shaped the feedback. Dropbox shaped sharing: one link, nothing to install.

Some decisions that came out of building it:

- **Press play first.** The first interface I got from AI was more complicated than I wanted. I went back to what I actually do when someone sends me a beat, which is listen. That decided what goes on the landing page and what waits until you open a project.
- **Try before signing up.** If I'm asking another producer to try something new, they should hear the difference between two versions and make a video before they make an account. That's why the guest workspace and demos exist.
- **The visualizer moved up.** I planned it as a stretch goal behind the library and sharing. It ended up at the top of the landing page, because posting a few bars the night I make something is a real part of how I work.
- **Pushing the AI on the details.** One visualizer look had a CRT screen I liked, but the line barely reacted to the music. I kept the look, described the specific problem, and reviewed each new version with audio playing until the trace followed the track.
- **Comparing by time has a limit.** If I add four bars to the intro, the hook moves, so the same timestamp is no longer the same moment. That's the first thing on the backlog.

## How it's built

| Layer | What it uses |
| --- | --- |
| App | Next.js 16, React 19 |
| Accounts, data, files | Supabase Auth, Postgres, private Storage |
| Hosting | Vercel, deployed from `main` |
| Audio and video | Web Audio and Canvas 2D for playback and visuals; [Mediabunny](public/video-licenses.txt) encodes MP4 (H.264 + AAC) in the browser, with WebM as a fallback |
| Tests | `node:test`, plus browser and database checks in GitHub Actions |

**How the data fits together.** A track has many versions (mixes). Each version has its own audio file, so a revision doesn't create a second copy of the song in search. A note stores its text, playback time and version ID. A listening link points at the track or project, not a file, which is why it can always serve the latest mix. Videos save their source version and timing, so reopening one after a revision still uses the original audio.

### Course concepts in practice

Afterbounce was built for MIS 325, *Building an Application with AI*, at Washington State University. These are the course concepts it uses and the choices they led to:

- **Version control.** The code lives on GitHub. `main` is the production branch, and every push runs the test suite, the database migrations and permission checks against a local Supabase instance, signed-out browser flows and a sharing check in a disposable workspace. A scheduled job checks that the live site and sign-in are reachable.
- **Deployment.** Vercel builds from the connected GitHub repository. Supabase keys are set as environment variables in Vercel, never committed; the server-only secret key is never exposed to the browser. Audio uploads go straight from the browser to Supabase Storage, because full mixes can exceed Vercel's request size limit.
- **Databases and security.** Each table has row-level security, so a producer can only read their own rows. Changes go through guarded database functions instead of open writes. Audio sits in a private bucket and plays through short-lived signed URLs. Turning off a link blocks new requests right away.
- **Building with AI.** I used AI assistants for the interface and the implementation (ChatGPT early on, then Codex and Claude). I set the direction, decided what stayed and what didn't, and checked the results by using the app and listening to it. The commit history and [REVIEW.md](REVIEW.md) show how that went.

## Run it locally

You need Node 24, npm, and FFmpeg with ffprobe on your `PATH`.

```sh
npm ci
npm test
npm run dev
```

The app opens at http://127.0.0.1:3250. Without Supabase settings it runs in local mode: data goes in SQLite and audio copies go in your OS app-data folder (`~/Library/Application Support/Afterbounce` on macOS).

To connect your own Supabase project and deploy to Vercel, see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Known limitations

- **Guest work is temporary.** The demo and guest projects reset when you reload, and guests can't create share links. Sign in to keep and share tracks. The older guest library at `/try` is the exception: it stays in your browser until you clear site data.
- **Comparing by timestamp breaks when the arrangement changes.** If the intro gets longer, the same time is a different moment.
- **Turning off a link isn't instant for audio already handed out.** A track link's audio URL can keep working for up to 10 minutes, and a project room's for up to 60 seconds. Audio already buffered can finish playing.
- **Video export runs in the browser.** Keep the tab visible while it renders. You get MP4 or WebM depending on the browser.
- **Uploads are capped** at 50 MB and 10 minutes per file.
- **Not every flow was verified in production for this release.** Signed-out playback and version switching were checked on the live site. Signed-in access and shared links pass the automated checks against a local Supabase instance but weren't separately re-checked in production.

## More detail

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): hosted setup, deployment and tests
- [DESIGN.md](DESIGN.md): interface references and design decisions
- [REVIEW.md](REVIEW.md): dated verification notes
- [docs/FEATURES.md](docs/FEATURES.md): the full feature walkthrough, visualizer studies and asset credits

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and please follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

## License

The code is released under the [MIT License](LICENSE).

Audio and artwork are not covered by that license and may not be reused without permission. That includes the recordings in `samples/`, `public/lab-audio/` and `public/opening/`, and the images in `public/lab-art/` and `public/welcome/`. Third-party assets keep their own licenses: fonts in `app/fonts/`, icons in `public/icons/lucide/`, the video encoder in [public/video-licenses.txt](public/video-licenses.txt), and the photo credited in [docs/FEATURES.md](docs/FEATURES.md).

Made for MIS 325.
