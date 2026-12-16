# Development and deployment

## Local setup

Use Node 24 and npm. Local music import and the tests require FFmpeg and ffprobe on PATH.

```sh
npm ci
npm test
npm run dev
```

The local workspace opens at http://127.0.0.1:3250. Run `npm run preview:review -- 3276 --synthetic` for an isolated preview, then open [the product homepage](http://127.0.0.1:3276/welcome). Without hosted settings it uses SQLite and immutable audio copies in the operating system’s private Afterbounce data directory (on macOS, `~/Library/Application Support/Afterbounce`). Import provenance stays there too. The hosted app reads from a separate Supabase project. Existing private music is never migrated automatically. Import scans run in the browser. The title comes from supported file tags or the filename. The scanner reads tagged tempo, key and mood where available and estimates missing musical details from the signal. Producers can correct the suggestions before saving. Audio uploads support MP3, WAV, M4A, FLAC and OGG up to 50 MB and 10 minutes, subject to browser decoding support in hosted mode.

## Connect a hosted project

1. Create a dedicated Supabase project. Apply the versioned SQL in [supabase/migrations](../supabase/migrations) in filename order. The migration creates the library tables, owner-read policies, guarded mutations and the private `afterbounce-audio` bucket.
2. Enable email/password authentication in Supabase. Configure the site URL and allow the production auth callback, including return paths for confirmation and recovery. After verifying your sending domain and enabling custom SMTP, install the [signup](../supabase/templates/confirmation.html) and [recovery](../supabase/templates/recovery.html) templates in Supabase Auth. Each link opens a confirmation page where a button redeems the one-time token. A mail preview can open the page without consuming it. Keep the team-only registration notice until both messages arrive at an external test address and their links work in a fresh browser. Then set AFTERBOUNCE_PUBLIC_EMAIL=1 in Vercel.
3. Import the GitHub repository into Vercel as a Next.js project, with `main` as the production branch. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and server-only `SUPABASE_SECRET_KEY` in production. The placeholder file [.env.example](../.env.example) names the settings. Store live credentials in the provider settings or inject them locally from a private credential store.
4. Deploy after setting the variables. Subsequent commits to the connected production branch trigger builds. Open the production URL in a signed-out session, import audio in **/try**, reload it, then test registration, login, account upload, shared feedback and link revocation in separate browser sessions.

In hosted mode, the browser sends audio directly to private Supabase Storage. The server verifies the producer before completing a revision. Playback uses time-limited signed URLs. Revoking a room blocks new requests immediately. An already issued audio URL can remain usable for up to ten minutes. The download toggle controls the explicit download action. Each new project-room playback request checks the active link, current project membership and latest mix. Its signed audio URL expires after 60 seconds. Audio already buffered by a browser can finish playing.

## Verification

Run `npm test` and `npm run build`. Automated checks cover library and revision integrity, concurrent saves, guest-link boundaries, direct-upload retry, authentication helpers, renderer behavior and exact hook ranges. The IndexedDB regression uses a disposable Chromium profile. Set `AFTERBOUNCE_TEST_CHROME` to your Chromium executable if it is installed outside the standard paths. GitHub runs the checks on pushes and pull requests. [Design references](../DESIGN.md) · [Independent reviews and production checks](../REVIEW.md).

GitHub Actions runs on every push and pull request. It runs the unit tests and a production build, applies the migrations to a local Supabase stack and checks the permissions, exercises signed-out flows in a browser, and tests project sharing, listener notes and revocation in a disposable workspace. A separate scheduled workflow checks that the public site, a listening page and Auth respond.

## Picking it back up

- `main` deploys to production on Vercel. Anything merged there ships.
- The database schema is the SQL in [supabase/migrations](../supabase/migrations), applied in filename order. The newest migration is from December 3, 2026.
- Start with `npm ci && npm test`. The one test that needs a Chromium browser (guest storage in IndexedDB) is skipped unless `AFTERBOUNCE_TEST_CHROME` points to one.
- Design reasoning is in [DESIGN.md](../DESIGN.md). Dated verification notes are in [REVIEW.md](../REVIEW.md).
