# Afterbounce

[Open the visualizer with the artist’s final master](https://afterbounce.vercel.app/try/visualizer/demo). It opens a 20-second passage in the guest library on this device. The [four-mix listening room](https://afterbounce.vercel.app/demo/studio) stays listen-only.

Try the poster editions on the same recording: [Flyer press](https://afterbounce.vercel.app/try/visualizer/demo?look=flyer), [Tube type](https://afterbounce.vercel.app/try/visualizer/demo?look=tube) and [Prism disc](https://afterbounce.vercel.app/try/visualizer/demo?look=disc). Choose **Highlight** and press Play to loop a four-second passage while you change styles in **Look**. The artwork stays visible alongside the active controls.

New visualizers use a type composition matched to the selected style. **Text** sets one face for the title, artist credit, BPM and key. Choose Bricolage Grotesque, Manrope, Bodoni Moda Italic or Barlow Semi Condensed. Long names wrap or scale to fit. BPM and musical key can appear separately, even with the title switched off. Use the tempo stepper or type a decimal BPM. The musical key picker supports major and minor with enharmonic spellings. Values are saved with the video without changing the recording. Earlier saved posters keep their original layout until a font is chosen. Portrait compositions reserve space for social-app overlays. Preview and export use the same browser renderer. No rendering service or external font request is needed.

The two public audio excerpts in `samples/` are the 0:16–0:36 passage of Michael Grund’s drum arrangement and final master. The complete recordings and project file are excluded. The added font licenses are beside their font files in `app/fonts/titles/`.

A producer’s workspace for reviewing music as it changes. Share a listening room, collect feedback at a timestamp, compare two mixes at the same playback position, and turn a hook into a video. Built for Michael Grund’s MIS 325 project.

## Try it

Open the [guest workspace](https://afterbounce.vercel.app/try) and add your own audio or try the drum arrangement from *Melody to master*. You can organize tracks, compare revisions, leave timestamped notes and save or export visualizers without signing in. Guest work lives in this browser. To keep a track in your account, open it and choose **Save track to account**. Check the destination and mix history, then choose **Copy to my library**. The copy starts private. Later edits to each copy stay separate. Clearing site data removes the browser copy.

In the [producer workspace](https://afterbounce.vercel.app/), confirm your email after signup, choose your producer name, then upload a mix, try *Melody to master*, or open your library. Returning producers can click their name at the bottom left and choose **Getting started** to revisit the welcome. On phones, tap the avatar in the header. Account confirmation and password recovery emails come from `accounts@afterbounce.grundex.co`. Open the newest email on your preferred device and confirm the action. Use [password recovery](https://afterbounce.vercel.app/login?mode=recover) to request a fresh reset link. The guest workspace and shared listening rooms stay open without signup.

In the producer library, choose **Add tracks → Use sample audio** to try the complete workflow. **Upload revision → Use sample revision** adds the second take. You can also upload your own audio. Each account starts with an empty private library.

- Press play in the library track sheet to hear the latest mix. Open a timestamped note to cue its original recording. On a note from an earlier mix, choose **Hear latest at** to check the same passage in the revision without leaving the library. **Back to track sheet** returns to that note with the list expanded. If you resolved it, you return to the track title. Expand the mix count to see earlier versions and the approved recording.
- On a track with two or more mixes, choose **Compare mixes**. Press Play and switch between **A** and **B** to hear the same passage in both recordings. With three or more versions, you can choose which recording plays on B. **Match levels** lowers the louder mix using the average signal level of each file. Close the comparison to return to your original mix, playhead and unfinished note.
- Drop one or more audio files onto a project’s empty library or existing track list. Open a track to see its mix history, notes and saved visualizers.
- If two tracks are ready and a third file can’t be read, choose **Add 2 ready tracks**. The queue lists what was saved to the project or library. Select a failed file to see the reason, retry its scan or remove it. You can add a corrected export in the same queue. **Done** returns you to the collection.
- Open a project with two or more tracks and choose **Arrange tracks**. Move each track earlier or later, then choose **Save order**. New additions go to the end, and uploading a revision keeps the track in place. Select **Listening order** in the sort menu to return to the saved sequence.
- To send a project in its saved order, open the project and choose **Share project → Create project link**. Anyone with the link can play the latest mixes, including tracks you add later. Reorder the project or upload a revision to update the listening room. **Turn off project link** closes it. Creating a new link gives you a different URL. On localhost the link works on this machine. Projects in the guest workspace stay in that browser.
- In a project listening room, play or scrub to the passage you want to discuss and choose **Copy link to this moment**. The link opens with that exact mix and time cued. The recipient presses Play when ready. If a revision replaces the referenced mix, the room explains the change and lets the listener choose a current recording.
- Open **Profile** from your name menu to choose a photo and banner. Preview the crop, then save. Public profiles show the saved artwork when published. Unpublishing closes both image URLs. Guests can save a profile on this device. A featured mix needs an active listening link.
- In **Settings → Appearance**, choose Light, Dark, or System. Your accent palette and reduced-motion preference are separate. System follows your device as it changes.
- Find tracks by title, tags, BPM, key or unresolved notes. Choose a sort order or select a tag. Returning from a mix or the visualizer restores your search in that tab.
- Open **Needs review** to search feedback by its wording, author, mix or timestamp. Choosing a note cues its original recording and leaves playback paused. Select the timestamp to hear it. When a mix has no open notes, the conversation links to remaining feedback on the same track.
- On **Upload revision**, use **What changed?** to tell listeners what to listen for in that mix. You can revise or clear the text under **Edit track details**. Switching mixes in the listening room also switches the handoff.
- **Feedback addressed** optionally links one existing note to the revision during upload. In the listening room, **Open original note** cues the source recording at the listener’s timestamp. **Back to revision** returns to the mix that addressed it, even after a newer upload. The producer controls the note’s resolution separately.
- Choose **Approve this mix** to mark the recording you want to keep. Uploading a revision leaves that decision in place. Listeners can use **Open approved mix** from the latest revision. The producer can move approval to another mix or remove it.
- Share a track with a revocable link. Guests can listen and leave named notes without registering. Notes belong to the mix loaded in the player. Selecting its timestamp or waveform marker plays that moment. Opening the same room after a revision loads the latest mix.
- Uploading a revision makes it current and preserves earlier mixes, comments and visualizers.
- Open **Make visualizer**, select a hook, and choose a style, palette, frame, intensity and optional title. Drag the waveform handles, enter exact times or choose a length in seconds. When the source mix has a tempo, choose 1, 2, 4 or 8 four-beat bars within its duration. Select **Full mix** to audition beyond the hook. **Set hook at playhead** moves the whole phrase to that point, fitting it inside the recording.
- To build a hook around feedback, select a note on the waveform or play its timestamp, then choose **Make visualizer from note**. The hook starts at the saved cue on that recording. A cue in the last half-second uses the final playable half-second, or the whole recording if shorter.
- Save the visualizer, then choose **Export hook video**. Keep the tab visible while the browser records, then download the clip. A supported browser produces MP4 or WebM with the original hook audio. Reopen the recipe after uploading another revision to use the earlier audio and settings.

## Development

Use Node 24 and npm. Local music import and the tests require FFmpeg and ffprobe on PATH.

```sh
npm ci
npm test
npm run dev
```

The local workspace opens at http://127.0.0.1:3250. Without hosted settings it uses SQLite and immutable audio copies in the operating system’s private Afterbounce data directory (on macOS, `~/Library/Application Support/Afterbounce`). Import provenance stays there too. The hosted app reads from a separate Supabase project. Existing private music is never migrated automatically. Import scans run in the browser. The title comes from supported file tags or the filename. The scanner reads tagged tempo, key and mood where available and estimates missing musical details from the signal. Producers can correct the suggestions before saving. Audio uploads support MP3, WAV, M4A, FLAC and OGG up to 50 MB and 10 minutes, subject to browser decoding support in hosted mode.

## Connect a hosted project

1. Create a dedicated Supabase project. Apply the versioned SQL in [supabase/migrations](supabase/migrations) in filename order. The migration creates the library tables, owner-read policies, guarded mutations and the private `afterbounce-audio` bucket.
2. Enable email/password authentication in Supabase. Configure the site URL and allow the production auth callback, including return paths for confirmation and recovery. After verifying your sending domain and enabling custom SMTP, install the [signup](supabase/templates/confirmation.html) and [recovery](supabase/templates/recovery.html) templates in Supabase Auth. Each link opens a confirmation page where a button redeems the one-time token. A mail preview can open the page without consuming it. Keep the team-only registration notice until both messages arrive at an external test address and their links work in a fresh browser. Then set AFTERBOUNCE_PUBLIC_EMAIL=1 in Vercel.
3. Import the GitHub repository into Vercel as a Next.js project, with `main` as the production branch. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and server-only `SUPABASE_SECRET_KEY` in production. The placeholder file [.env.example](.env.example) names the settings. Store live credentials in the provider settings or inject them locally from a private credential store.
4. Deploy after setting the variables. Subsequent commits to the connected production branch trigger builds. Open the production URL in a signed-out session, import audio in **/try**, reload it, then test registration, login, account upload, shared feedback and link revocation in separate browser sessions.

In hosted mode, the browser sends audio directly to private Supabase Storage. The server verifies the producer before completing a revision. Playback uses time-limited signed URLs. Revoking a room blocks new requests immediately. An already issued audio URL can remain usable for up to ten minutes. The download toggle controls the explicit download action. Each new project-room playback request checks the active link, current project membership and latest mix. Its signed audio URL expires after 60 seconds. Audio already buffered by a browser can finish playing.

## Verification and sources

Run `npm test` and `npm run build`. Automated checks cover library and revision integrity, concurrent saves, guest-link boundaries, direct-upload retry, authentication helpers, renderer behavior and exact hook ranges. The IndexedDB regression uses a disposable Chromium profile. Set `AFTERBOUNCE_TEST_CHROME` to your Chromium executable if it is installed outside the standard paths. GitHub runs the checks on pushes and pull requests. [Design references](DESIGN.md) · [Independent reviews and production checks](REVIEW.md).

Course references include [Kwon’s Git and GitHub walkthrough](https://wsu.instructure.com/courses/1886734/files/156805672), [Supabase and Vercel walkthrough, slides 25 and 36–43](https://wsu.instructure.com/courses/1886734/files/156864430), [revised guide](https://wsu.instructure.com/courses/1886734/files/156441279) and [Stage 2 form](https://wsu.instructure.com/courses/1886734/files/156441281).
