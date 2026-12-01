# Afterbounce

A local producer library with listening links, timestamped feedback, and mix history. Built for Michael Grund’s MIS 325 project.

## Run locally

Requires Node 24+ (tested on Node 25), npm, and FFmpeg/ffprobe on PATH.

~~~sh
npm install
npm run dev
~~~

Open http://127.0.0.1:3250. The server binds only to this Mac. Run npm run build to check a production build; npm start serves that build locally. There is no deployment configuration or remote repository.

## The core workflow

1. Add a track with MP3, WAV, M4A, FLAC, or OGG audio, up to 50 MB / 10 minutes.
2. Search by title, comma-separated tags, BPM, or key. Tempo/key are user-entered; imports may use values in filenames. No automatic tempo/key analysis is claimed.
3. Play the real audio and seek on its generated waveform.
4. Share a track to create a local listening-room URL. It opens the current mix and supports older mixes.
5. Leave a named note at a playback time. The note is permanently tied to the loaded version.
6. Upload a revision. After successful validation and saving, it becomes current without replacing the earlier audio or notes.
7. Resolve or reopen notes in the producer workspace. Enable explicit downloads or revoke the listening link in Share.

The download toggle removes the download action and blocks its endpoint in the listening room. Playable browser audio can still be captured; the toggle is not DRM.

## Storage and boundaries

The source folder contains no music, personal database, import paths, or credentials. Local data lives in ~/Library/Application Support/Afterbounce/:

- library.sqlite: tracks, versions, comments, settings, and share tokens.
- media/: immutable audio copies identified by content hash.
- imports.jsonl: source paths and import provenance.

Original music files are unchanged. Waveforms/duration are measured with local FFmpeg; audio is never sent to an external analysis service. SQLite transactions serialize revisions and keep each current-version update atomic. The private storage directory can be overridden with AFTERBOUNCE_DATA_DIR, primarily for isolated tests.

This is a single-owner local prototype: anyone using the Mac can open the producer workspace. Listening-room routes enforce token-to-track relationships, but they are not a substitute for production account security. Before any hosting, replace local storage with Supabase Auth/database/private storage, enforce owner authorization, and review demo-media permissions. Do not expose this development server to a network or deploy its local storage adapter.

## Validation

Run npm test. Tests use generated audio and an isolated temporary database. They check revision identity, old-player comments, failed-upload behavior, validation, cross-track share access, revocation, audio byte ranges, download controls, origin checks, multipart uploads, and note resolution. The production build validates the Next.js app.

## Next

Production authentication/storage, automatic BPM/key estimation, and version-bound visualizer export are later stages. Current focus is the complete library → review → revision loop.

Course sources: [revised guide](https://wsu.instructure.com/courses/1886734/files/156441279), [Stage 2 form](https://wsu.instructure.com/courses/1886734/files/156441281), and [project checklist](https://wsu.instructure.com/courses/1886734/files/156805042).
