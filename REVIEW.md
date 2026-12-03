# Afterbounce verification

## Linking a revision to feedback — December 2, 2026

With three synthetic mixes, a producer linked the second upload to a note at 0:02 on the first recording and left the third upload unlinked. The source opened paused at 0:02, including after resolution. Back to revision returned to the second upload. Cancelling a switch preserved an unsent draft.

Chromium and WebKit exercised the guest workflow at phone and desktop widths in light and dark modes. Keyboard checks included 320px light and 390px dark. Opening a resolved source and reloading focused its timestamp. Returning focused the original-note button. Guest sessions made zero private API requests.

In a 390px Chromium guest session, opening a revision’s own review-queue note, following its linked original note and pressing browser Back restored focus to the row that started the review. The same check passed after reloading the original note.

Two mixes named “Rough bounce” contained the same comment by Lee at 0:02. On phone and desktop, the picker distinguished Mix 1 and Mix 2. The saved handoff opened the chosen Mix 1 cue and returned to Mix 3. The upload retry regression separately checks that a producer receives their uploaded mix ID when another tab has already made a newer mix current.

Storage checks covered older SQLite and IndexedDB mixes, references to unrelated tracks, unchanged resolution status, and a lost upload acknowledgment. Disposable PostgreSQL tests exercised owner isolation, atomic finalization and retention of the first saved reference on retry.

On production, a signed-out listener’s 0:02 comment stayed open when the producer linked it to the second mix. After the producer resolved it and uploaded a third mix, the same listening link opened the third mix. From the second mix the listener could still play the resolved original cue and return directly to the second mix. Revocation closed the room. The temporary producer and synthetic media were removed. [Release checks](https://github.com/grundexco/afterbounce/actions/runs/47016558456)

## Finding unresolved feedback — December 2, 2026

The original review list showed the latest mix’s metadata even when an earlier recording needed attention. After resolving the last visible note, the conversation gave no direct route to open feedback on another mix.

The revised queue was checked in fresh signed-out Chromium and WebKit sessions at 390px and 1280px in both light and dark modes. The fixture used synthetic audio, three open notes and a resolved note at the same timestamp as one open note.

1. Searching found the open notes on their source mixes. Keyboard selection opened the exact comment and focused its timestamp with playback paused. Selecting the timestamp played the original recording.
2. Returning to the queue restored the search and focused row. Reloading a direct note URL in WebKit restored the mix, cue and keyboard focus.
3. Resolving the final open note on the revision offered the next note on the original. Cancelling the switch preserved an unsent draft. Resolving all three notes emptied the queue, and opening the track from All tracks still started its latest mix at zero.

Two-tab Chromium checks also covered changing the selected cue, closing it and resolving it remotely. Reload restored the newly selected cue. Reopening a remotely resolved note left the other tab paused at the producer’s chosen position.

## Revision handoffs — December 2, 2026

A producer added a handoff while uploading a new mix. A signed-out listener reopened the same production link and saw the handoff on the latest mix. Selecting the original mix brought back the listener’s 0:02 note and played that cue. The producer edited, reloaded and cleared the handoff. Revoking the room stopped access. The test used a disposable account and synthetic audio, both removed afterward. [Feature commit](https://github.com/grundexco/afterbounce/commit/564aeb5)

Chromium and WebKit guest sessions exercised upload, editing, reload and removal at 320, 390 and 1280 pixels in light and dark modes. Multiline text and a long unbroken reference fit the narrow player. Guest sessions issued no private API requests. Existing SQLite and IndexedDB mixes reopened with a blank handoff. The hosted database checks covered atomic upload, preserving edits after a retry, and a 500-character limit.

In a two-tab guest session, each editor drafted a different handoff for the same revision. The second editor saw the first editor’s saved text alongside their own draft. Both choices kept the edit form open until Save details. A third tab verified the stored text before and after each save and reopened the original mix with its own handoff intact.

A separate Chromium check interrupted a track title update after the mix handoff had saved. Another tab confirmed the saved handoff. Retrying from the original editor restored the producer’s chosen text and saved the new title.

## Public signup and password recovery — December 2, 2026

The production forms sent three emails from `accounts@afterbounce.grundex.co` through Supabase Auth and Resend. A private test inbox received each message. The tests opened links from the received email in fresh browser sessions and removed both disposable accounts afterward.

| Production path | Observed result |
| --- | --- |
| Signup → confirm → onboarding | A mail preview left the signup link usable. Confirming created a session, saved the producer name and returned to the settings page requested before signup. |
| Forgot password → new password → sign in | The emailed reset link opened the password editor. After sign-out, the old password failed and the new one opened the private library. |
| Request another confirmation | The form sent a replacement message. Its link confirmed the pending account. The receiving mail server reported SPF, DKIM and DMARC pass. |
| Public access | Registration, recovery and resend each showed the public form and a link to the guest workspace. Signed-out private library requests still required authentication. |

At verification, Supabase allowed 30 authentication emails per hour with a 60-second per-address cooldown. The inbox was on the project's Resend receiving domain. Gmail and Outlook inbox placement were outside this check. [Live signup](https://afterbounce.vercel.app/login?mode=register) · [Password recovery](https://afterbounce.vercel.app/login?mode=recover)

## WebKit guest storage and account confirmation — December 2, 2026

In a fresh WebKit session on macOS, importing a WAV stalled while IndexedDB saved the file. The fix stores the audio bytes and MIME type together. The production guest test imported a recording, saved a visualizer, uploaded a revision, reloaded and played the original hook. Clearing the library in another tab stopped playback. The browser made no private API requests. A second test posted and played notes at two and seven seconds, then retried a blocked playback request. Light, Dark and System also passed in WebKit. An automated Chromium test reopens audio from both storage formats. [Guest storage fix](https://github.com/grundexco/afterbounce/commit/5e5c42f)

A fresh browser on production redeemed a provider-issued signup token, completed onboarding and returned to the requested workspace with both query parameters. A separate recovery test saved a new password, rejected the old password and signed in again. Both tests used disposable accounts and links built from the repository templates. This check preceded the live email delivery test above. [Signup and onboarding](https://github.com/grundexco/afterbounce/commit/4f81d6d) · [Recovery](https://github.com/grundexco/afterbounce/commit/3e9dbd4)

## Light mode, first-share links and producer workflows — December 2, 2026

The first-share release passed all 53 automated tests, the production build and the signed-out route checks. Browser checks used generated recordings and disposable accounts and sessions. [Live app](https://afterbounce.vercel.app) · [First-share fix](https://github.com/grundexco/afterbounce/commit/14dfbc0)

| Workflow | Where checked | What passed |
| --- | --- | --- |
| Guest entry and settings | Production and CI | Home and `/try` opened a guest library. Guest profile, three settings pages and guest Studio loaded. Private Studio and onboarding redirected to login. The private library and projects APIs returned 401. Missing guest tracks, projects and Studio sessions led back to the library. |
| Library and uploads | Production guest | Multiple WAVs dropped into a populated project survived reload. A PDF was rejected. Five synthetic recordings across WAV, MP3, M4A, FLAC and Ogg scanned at 120 BPM, and manual title/mood edits persisted. Search, sort, project context and keyboard focus survived Studio and browser history. |
| Comparison, notes and export | Production guest | Swapped nonadjacent mixes at 4.3 seconds. A shorter mix stopped at its endpoint. An earlier note and visualizer reopened on their source mix. Full-mix audition kept the hook intact. A downloaded H.264/AAC MP4 measured 2.009 s and matched the original 440 Hz hook in all seven sample windows. A separate local check cancelled and retried an export using the WebM fallback (VP9/Opus). |
| Appearance and mobile | Production guest, 320–1280 px | Light, dark and system appearance persisted across reload and synchronized between tabs. Explicit overrides survived OS changes. The menu, upload queue and mix room fit the tested widths. Sampled text on opaque surfaces met 4.5:1 for normal text and 3:1 for large text in the checked states. |
| Producer and listener | Production, separate browser sessions | A newly provisioned producer signed in, set a name and completed onboarding. The first share URL worked while the library refresh was deliberately held. The producer enabled downloads. A signed-out listener posted at 0:02, reopened the stable link on the latest revision, and played the note on its original. The producer reopened the original recipe, moved the track between projects, retried an upload without duplication, revoked the room and signed out. Temporary audio and accounts were removed. |
| Public artist artwork | Production, two disposable producers | Owner-specific image storage kept accounts isolated. The published profile, avatar and banner loaded independently. The image responses used `no-store`; both image URLs returned 404 after the producer unpublished the profile. |
| Password recovery | Production, fresh browser session | Previewing a provider-issued recovery link caused zero verification requests. A user click redeemed it. Mismatched passwords showed validation, the new password worked, the old one failed and reusing the spent link showed recovery guidance. |

The release check used a provider-issued recovery token in a link built from the repository’s email template. Sender verification was pending during this earlier check. Phone results above used Chromium viewport emulation. Native iOS and Android devices were outside this pass. [GitHub checks](https://github.com/grundexco/afterbounce/actions/runs/46997932893)

## Comparing revisions, auditioning hooks and choosing a look — December 1, 2026

All 49 automated tests and the production build passed. The signed-out checks cover both the home page and the guest library. Browser tests used synthetic audio. [Application commit](https://github.com/grundexco/afterbounce/commit/4e8353e) · [GitHub checks](https://github.com/grundexco/afterbounce/actions/runs/46830822389)

| Independent review | Score | Observed result |
| --- | --- | --- |
| Revision comparison | 10/10 | Two nonadjacent mixes swapped at 4.30 seconds. Comparing to a shorter mix past its end paused at that endpoint. Cancelling a switch kept an unsent note. |
| Comment playback and recovery | 10/10 | Both the timestamp and the waveform marker played the cue. A blocked attempt kept the selection. Retrying started playback and cleared its warning. Posting or resolving alone kept paused audio paused. |
| Keyboard and small-screen audition | 10/10 | At 320 and 390 px, full-mix playback left a saved four-second hook intact. Placing it at the end preserved the entire phrase and returned focus to Play hook. |
| Source fidelity in video export | 10/10 | After a revision and an audition outside the hook, the exported MP4 measured 2.015 seconds. Its audio matched the original two-second, 440 Hz hook across seven samples. This check ran locally in Chromium. |
| Visualizer style choices | 10/10 | Three distinct previews changed with the palette. Signal and Ember reopened on the original mix at 1.25–5.25 seconds after a revision. Keyboard and phone checks passed. |

In a separate production test, a signed-out listener posted a note at two seconds, then reopened the same link after the producer added another mix. The room opened the latest mix. Selecting the original brought back the note and played its cue. The saved visualizer also stayed with the original. The test removed its temporary producer and audio.

## Project imports, hook timing and library navigation — December 1, 2026

The production guest workspace passed signed-out browser tests for all three changes using synthetic recordings. The build and all 49 automated tests passed. Five independent reviewers scored the specific workflows they checked. [Application commit](https://github.com/grundexco/afterbounce/commit/0a00c85) · [GitHub checks](https://github.com/grundexco/afterbounce/actions/runs/46802721254)

| Review | Score | Observed result |
| --- | --- | --- |
| Project imports | 10/10 | Two WAVs dropped on an existing track row landed in the selected project and survived reload. The queue identified a rejected PDF. A second project stayed empty. |
| Musical timing and source fidelity | 10/10 | At 120 BPM, four bars saved at 1.5–9.5 seconds. After a 90 BPM revision the recipe reopened and played the original mix. Short files and missing tempos kept manual controls. |
| Library navigation | 10/10 | Search, sort and the matching row survived Studio, reload and browser Back and Forward. The Needs review breadcrumb restored that queue on a phone. |
| Keyboard and small screens | 10/10 | At 320 px, keyboard input opened the import dialog and selected a hook length. Focus returned to the originating row. The accessibility tree exposed the selected preset. Spoken screen-reader output was outside this check. |
| Guest privacy | 10/10 | Local source and regression checks verified guest audio stayed in the browser, searches stayed out of URLs and clearing a guest workspace invalidated filters across tabs. |


## Guest-first production release — December 1, 2026

The app release at `3174b45` passed 44 automated tests and a production build. Five independent reviewers rated the workflows below after reproducing issues and retesting the fixes. Tests used synthetic recordings. [Production guest workspace](https://afterbounce.vercel.app/try) · [Application commit](https://github.com/grundexco/afterbounce/commit/3174b45) · [GitHub checks](https://github.com/grundexco/afterbounce/actions/runs/46800744016)

| Review | Score | Observed result |
| --- | --- | --- |
| Producer workflow | 10/10 | A note at 0:04 and a 3.2–9.5 second Ribbon hook reopened on the original mix after a revision and reload. Returning from the studio restored the project. |
| Audio import | 10/10 | Five supported formats imported. A synthetic 120 BPM phrase retained its tempo at seven durations from 7.5 to 120 seconds. Embedded MP3 tags and edits survived a reload. |
| Desktop, phone and keyboard navigation | 10/10 | A 390 px screen showed two full-width track rows. Opening a track moved keyboard focus to its title. Returning restored focus to the same row. |
| Profiles, settings and privacy | 10/10 | A guest reset cleared saved and unsaved profile details in another open tab while preserving the separate local producer profile. Theme and motion preferences persisted. |
| Guest-first release | 10/10 | The production guest workflow completed without private API requests or browser errors. Signup and recovery disclosed team-only email delivery before data entry. |

A separate live test created a temporary producer and verified private storage uploads, project membership across retries, timestamped listener feedback, revision history and a mix-bound visualizer. The public artist page returned 404 while private. Publishing made it visible, and revoking its featured mix removed that link. The test removed its temporary account and synthetic recordings. Public email registration awaits a custom sender by Michael’s choice.

## Earlier local prototype review — December 1, 2026

Five independent reviewer agents examined Afterbounce from different perspectives. All ultimately rated the scoped local prototype 10/10 after findings were repaired. These are qualitative reviews of the requested local workflow, not a certification of production readiness or a prediction of an instructor grade.

## Scope and evidence

The reviewed workflow is library → listen/share locally → comment → upload revision → choose a hook → preview/save a visualizer bound to the source mix → reopen it after another revision. Video export, accounts, automatic musical analysis, internet collaboration, and deployment are outside this pass.

Reviewers independently inspected source and, where relevant, ran isolated tests. The main agent operated the actual browser and provided observations and desktop/mobile captures. The reviewer agents did not each operate a separate browser; accessibility review did not include a live screen-reader session.

| Perspective | Review agent | First rating | Final rating | Findings addressed |
| --- | --- | --- | --- | --- |
| Data integrity and persistence | `review_data_integrity` | 9/10 | 10/10 | Exact fractional audio endpoints; source identity and concurrent-save safety verified |
| Audio and timeline interaction | `review_audio_interaction` | 7/10 | 10/10 | Fractional ranges, background playback, frame scheduling, preview seeking |
| Accessibility and error recovery | `review_accessibility`, fresh `review_accessibility_final` | 8/10 | 10/10 | Editable time buffers, per-field pending state, exact limits, disabled keyboard controls, reduced motion, focus transfer, inline errors |
| Visual design and responsive layout | `review_visual_design`, fresh `review_visual_final` | 9/10 | 10/10 | Saving reachable in long mobile inspector; hierarchy and layout checked in actual captures |
| Producer workflow and revision continuity | `review_workflow`, fresh `review_workflow_final` | 8.5/10 | 10/10 | All visualizer links protect note drafts; upload confirms before discarding an unsent note; precise saved-range labels |

Follow-up rounds caught additional issues instead of simply accepting the first fixes: accessibility remained 9/10 until keyboard focus and time-error recovery were corrected; producer workflow remained 9/10 until revision uploads protected unposted notes.

## Automated verification

`npm test`: 21 passing tests. Tests generate their own audio and databases outside the repository. Coverage includes revision/comment identity, failed uploads, token-to-track boundaries, download permissions, byte ranges, origin/host checks, immutable recipe source, persistence across process restart, stale-save conflicts, range validation, fractional/sub-half-second source durations, renderer geometry, and long titles.

Reviewer probes additionally exercised 7,485 range boundaries and 1,512 audio-range edge cases. A two-process conflicting update check accepted one write and rejected the stale write with 409. `npm run build` succeeds. No dependency was added for the visualizer.

## Actual browser checks

- Generated audio: choose a 2–9 second hook; set Ribbon, Ember, square; save; upload a revision; reopen the earlier recipe and verify its original audio source, hook, and settings.
- Play the real audio, loop within the hook, scrub, and adjust handles with the keyboard. Preview animation and UI clock run separately. Hidden-page playback pauses.
- Cancel leaving a library note through the visualizer link; the note remains. Cancel the revision-upload confirmation; the note, selected file, mix name, and modal remain. Accept it; the new mix becomes current and the previous visualizer remains on its source.
- Enter an invalid start time, then a valid end time. Save stays blocked, focus returns to the invalid input, and its instruction uses the current bounds. Two simultaneous field errors remain above the recovery presets. Full-mix selection clears both pending fields and errors.
- Activate overlay Play with Enter: focus transfers to the persistent Pause control. A 390 × 480 viewport scrolls that control into view. Enter pauses.
- Desktop and 390px mobile layouts were inspected. No horizontal page overflow; the Save action stays reachable while scrolling the inspector. Reduced-motion behavior, accessible names/states, and contrast were reviewed.

The disposable QA track, recipes, revisions, and generated audio were removed after testing. A before/after comparison confirmed that all non-QA database records were unchanged. Four private music tracks remain. Original files were never modified.

## Development history

Each major change was committed locally:

- `7d670fd` — version-bound recipe storage and API tests.
- `9d58be1` — original audio-reactive rendering styles and tests.
- `614ef4d` — hook-selection studio and library reopening.
- `ac8294b` — timeline, motion, and draft-protection review fixes.
- `a95047f` — independent field validation, keyboard focus, and revision-upload draft protection.

The documentation commit follows these feature commits. Private audio, databases, credentials, and local import provenance are not tracked. No remote repository or deployment was created.

## Hosted application follow-up

The later hosted release adds per-producer accounts and storage, a signed-out demo, same-position mix comparison and video export. The ratings above describe the earlier local prototype. The following checks cover the newer work.

| Check | Evidence |
| --- | --- |
| Accounts | Real GoTrue, PostgreSQL and a local mail capture completed registration, email confirmation, password sign-in, password reset and sign-out. The changed password worked and the old password was rejected. |
| Library and sharing | An optimized Next build, real account sessions, PostgREST and PostgreSQL exercised two independent producers. The second account saw an empty library and could not read or change the first account’s mix or visualizer. Guest comments remained on the earlier mix after a revision. A revoked room returned 404. |
| Uploads | A 5 MB synthetic file went through the Supabase SDK’s signed upload builder against a test Storage endpoint. A retry reused the transferred file. The database test checked the stored object's size and MIME type. The actual cloud Storage service still needs a transfer and playback check when provisioned. |
| Producer interaction | Browser checks used disposable tracks. Selecting an unresolved note on the first mix and switching to the revision retained the 8-second playhead. Demo upload preserved an edited track title. Revoking an open guest room removed its player and feedback on refresh. |
| Video export | A three-second hook produced a 900 × 900 H.264 MP4 with audible AAC audio. A second browser check saved a new edit while a 14-second export ran. The finished download retained the original name and save number, and the newer save could start its own export. |
| Public demo | A signed-out browser played both 17.778-second synthesized tracks on a temporary Vercel deployment. Switching takes while playing preserved the 4.503-second position. Byte-range requests returned 206. |

## Signup and first mix

In a browser connected to local Supabase Auth and PostgreSQL, a new producer registered, chose a name and opened the demo upload form. The form contained Relay, First mix, 108 BPM and F minor. The private library stayed empty until the producer chose to save. The upload-your-own choice opened the upload form with no file selected. Signing out partway through setup and signing back in returned to setup. After completing setup, the same account signed directly into its library with its chosen name.

Local email capture also exercised the confirmation-required and password-recovery paths. A returning account created before onboarding opened its existing library. Producers can choose **Getting started** in their account menu to replay the welcome. Browser checks covered the desktop menu, the mobile avatar, keyboard navigation, focus after Escape, and the accessible name of the first-mix dialog. The Mac workspace and anonymous listening rooms remain usable without an account.

GitHub checks the server-rendered login form in the production build. Before JavaScript loads, the form uses POST and its fields and Sign in button are disabled.

A second pass with disposable accounts verified name and password changes, sign-out from the profile menu and sign-in with the updated password. Signing out closed the same producer’s other open library tab. The server checks that the signed-in producer matches the displayed account before applying a profile change.

Five reviewers rated their respective scopes 10/10 after the reported issues were addressed: first-time usability, keyboard accessibility, account identity, the first-mix save, and local release readiness. The checks ran against local services. The later production check below covers hosted email signup and private audio storage.


## Production verification, December 1, 2026

Vercel built the `main` commit `bc20129` from GitHub using Next.js and Node 24. A dedicated Supabase project hosts account authentication, track data and private audio in US West (Oregon). [Production library](https://afterbounce.vercel.app/) · [Public demo](https://afterbounce.vercel.app/demo)

A browser starting signed out registered a producer and received a confirmation email from Supabase. Opening the email in that browser led to onboarding. The producer chose a name and saved the synthetic Relay demo. The production player played its 17.778-second WAV from private storage. After sign-out, a second sign-in opened the existing library and retained Relay. A separate request without cookies received HTTP 401 from the private library and HTTP 206 for a range of the public demo audio.

The test used a Supabase team member’s inbox. Public registration with email confirmation requires a custom SMTP sender under the current Supabase delivery restrictions. [Email delivery settings](https://supabase.com/docs/guides/auth/auth-smtp)
