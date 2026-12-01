# Afterbounce

A local producer library with listening links, timestamped feedback, mix history, and audio-reactive visualizer recipes. Built for Michael Grund’s MIS 325 project.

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
8. Choose **Make visualizer** from the mix you are listening to. Drag a hook, enter exact times, or use the 15-second, 30-second, or full-mix presets.
9. Preview Orbit, Ribbon, or Signal with four palettes, portrait/square/landscape frames, adjustable intensity, and optional titles. Playback uses the actual source audio; loop and scrub the selected hook.
10. Name and save the visualizer. Upload a revision, then reopen the saved visualizer from the library: its hook and appearance still use the original mix. Saving a separate copy preserves the previous recipe.

Saved recipes include the exact version ID, hook start/end, appearance, and revision counter. Concurrent edits cannot silently overwrite each other. Unsaved visualizer edits and unposted comments receive leave protection; invalid time entries remain editable until corrected. Keyboard controls and reduced-motion preferences are supported. This is a live preview and saved-settings workflow; it does not export video yet.

The download toggle removes the download action and blocks its endpoint in the listening room. Playable browser audio can still be captured; the toggle is not DRM.

## Storage and boundaries

The source folder contains no music, personal database, import paths, or credentials. Local data lives in ~/Library/Application Support/Afterbounce/:

- library.sqlite: tracks, versions, comments, visualizer recipes, and share tokens.
- media/: immutable audio copies identified by content hash.
- imports.jsonl: source paths and import provenance.

Original music files are unchanged. Waveforms/duration are measured with local FFmpeg; audio is never sent to an external analysis service. SQLite transactions serialize revisions and keep each current-version update atomic. The private storage directory can be overridden with AFTERBOUNCE_DATA_DIR, primarily for isolated tests.

This is a single-owner local prototype: anyone using the Mac can open the producer workspace. Listening-room routes enforce token-to-track relationships, but they are not a substitute for production account security. Before any hosting, choose hosting-compatible database/private media storage, enforce owner authorization for private libraries, and review demo-media permissions. Supabase is one planned option, not a course requirement. Do not expose this development server to a network or deploy its local storage adapter.

## Validation

Run npm test. Tests use generated audio and an isolated temporary database. They check revision identity, old-player comments, failed-upload behavior, validation, cross-track share access, revocation, audio byte ranges, download controls, origin checks, multipart uploads, and note resolution. Visualizer checks cover exact source identity after a revision and process restart, stale-save conflicts, invalid settings, fractional audio endpoints, hook movement, and audio-driven renderer behavior. All 21 tests pass as of December 1, 2026. The production build validates the Next.js app. See [review evidence](REVIEW.md) for browser checks and five independent review perspectives, and [design rationale](DESIGN.md) for references.

## Next

Video export, automatic BPM/key estimation, and production authentication/storage remain later stages. No public repository, deployment, external audio upload, or coursework submission was performed. The local library → review → revision → saved visualizer loop is complete for this pass.

Course sources: [revised guide](https://wsu.instructure.com/courses/1886734/files/156441279), [Stage 2 form](https://wsu.instructure.com/courses/1886734/files/156441281), and [project checklist](https://wsu.instructure.com/courses/1886734/files/156805042).
