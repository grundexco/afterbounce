# Afterbounce design

The visualizer turns a moment in a producer’s mix into a reusable visual treatment. Its central promise is continuity: reopening a saved visualizer restores the exact source audio, hook range, and appearance, even after the track receives a revision.

## Interaction and visual direction

The editor uses a preview, timeline, and inspector. The preview receives the largest area; hook selection sits directly beneath it; appearance controls occupy a compact side column. This keeps the relationship between sound, timing, and image visible while editing.

- **Choose the moment.** Drag either range handle to trim, drag the selection to move it, or enter precise start/end seconds. The 15-second, 30-second, and full-mix presets provide starting points. Looping makes repeated listening part of selection rather than a separate task. Keyboard adjustments provide an alternative to dragging.
- **Shape the image.** Orbit, Ribbon, and Signal have different motion structures. Four restrained palettes, three aspect ratios, and one intensity control keep the initial decision set small. Titles and credits are progressively disclosed. The visuals are generated from the playing audio through Web Audio and Canvas, rather than an unrelated looping animation.
- **Preserve the source.** The source strip identifies the current or earlier mix. Saved visualizers remain discoverable from the track library across revisions. Save state is explicit, and the saved recipe references an immutable audio version rather than whichever version happens to be current.

Afterbounce opens in a muted silver light theme. The mix room puts the recording label and waveform in a recessed monochrome display above a circular playback control. The library repeats the display on each row at a smaller scale. The early iPod’s separation of screen and physical transport informed both views. [Apple’s iPod model guide](https://support.apple.com/en-us/103823)

The producer can choose Dark or System and a Fern, Graphite, or Amber accent in Appearance. Reflections sit on control edges, and the phone account menu has an opaque backing so labels stay readable over a busy project. A reflective disc and clear sleeve identify the empty library. Devices that request reduced transparency or increased contrast receive opaque navigation surfaces. [Apple’s materials guidance](https://developer.apple.com/design/human-interface-guidelines/materials)

## Reference analysis

These are public-interface and official-documentation references, not a logged-in competitor audit. Patterns are adapted to this task; no competitor assets or source code were copied.

| Reference | Useful observation | Afterbounce application |
| --- | --- | --- |
| [[untitled]](https://web.untitled.stream/) | Its public product page connects work-in-progress music, version history, looping/trimming, and visual snippets. | Keep visualizer creation inside the music workflow. Binding a recipe to its exact mix is Afterbounce’s implementation decision, not a claim about a competitor’s internal data model. |
| [Musicvid editor](https://musicvid.org/editor) | The inspected public editor separates editing controls, preview, and transport; its template flow begins with a visual direction. | Provide a few immediately usable looks and a prominent preview, while limiting controls to the hook workflow. |
| [Theatre.js Studio](https://www.theatrejs.com/docs/latest/manual/Studio) | Separates outline, property details, and a sequence editor. | Borrow the preview/inspector/timeline hierarchy without exposing a full animation-authoring environment. |
| [Wavesurfer Regions](https://wavesurfer.pages.dev/docs/plugins/regions/) | Audio regions support dragging, resizing, and independent segment playback. | Pair direct waveform manipulation with precise numerical inputs and looping. |
| [Tweakpane bindings](https://tweakpane.github.io/docs/input-bindings/) | Compact controls bind directly to numeric, color, text, and boolean parameters. | Use a small appearance inspector with immediate feedback and grouped settings. |

## Tooling decisions

No new runtime dependency was added for this editor. Existing React, Canvas 2D, and Web Audio cover the current range-selection and preview scope.

- **Wavesurfer** is BSD-3-Clause. It remains an option if waveform zoom and more complex region editing become necessary. Its current examples distinguish v8 beta from v7 guides; integration would need a pinned version. [License](https://github.com/katspaugh/wavesurfer.js/blob/main/LICENSE) · [versioned example note](https://wavesurfer.pages.dev/examples/regions/)
- **Tweakpane** is MIT and dependency-free, with state import/export. It could help tune future generative effects during development. [Repository](https://github.com/cocopon/tweakpane) · [state documentation](https://tweakpane.github.io/docs/misc/)
- **Theatre.js** separates Apache-2.0 core from AGPL-3.0 Studio. Neither is embedded here; keyframe authoring is outside this pass. [Official license explanation](https://github.com/theatre-js/theatre#license)
- **Motion Canvas** is MIT and focuses on programmed vector animation with a realtime editor. It is a possible later authoring reference, not a current dependency or promised export solution. [Official repository](https://github.com/motion-canvas/motion-canvas)

The requested **Reverse Engineer Anything** skill was searched for in accessible local skill collections and plugin discovery but was not found or installed. The comparison above uses direct public inspection and primary documentation instead. No private music was uploaded to any reference service.

## Library and listening-room iteration

We inspected the public surfaces below and used the behavior visible to a listener or described by the product team. Account-only areas were outside this comparison. The examples influenced interaction choices. Afterbounce’s artwork is generated from its own audio.

| Reference surface | Observable pattern | Afterbounce decision |
| --- | --- | --- |
| [untitled public site](https://web.untitled.stream/) and its [developer-authored app listing](https://apps.apple.com/us/app/untitled/id6445854828) | [untitled] presents sharing, loops, revisions and snippets as parts of the ongoing project. Its developer describes projects and folders as the place where collaborators organize work in progress. | Keep one listening room through revisions. A listener can switch between two mixes at the same playback time, then reopen feedback on the version they heard. |
| [SoundCloud track](https://soundcloud.com/odesza/a-moment-apart) and [comment controls](https://help.soundcloud.com/hc/en-us/articles/115003566008-Comments) | The public track has playback, sharing, a composer and a comment list. The official guide illustrates locating feedback at a moment on the waveform. | Selecting a note marker seeks to the moment and shows the author and text inside the player. “Needs review” locates mixes with unresolved feedback across a producer’s library. |
| [Spotify album page](https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy), [public album embed](https://open.spotify.com/embed/album/4LH4d3cOWNNsVw41Gqt2kv) and [sort controls](https://support.spotify.com/us/article/sort-and-filter/) | Art anchors the album, while individual tracks retain legible titles and durations. Library search and sort solve different tasks. | Keep a compact title, tempo and duration per row. Provide distinct sort, collection and search controls, including on a phone. Sorting keeps playback on the selected mix. |
| [BeatStars marketplace](https://www.beatstars.com/) | Search leads into track results with clickable descriptive tags. | Tags on the selected track filter the library. Search combines title, tags, BPM and musical key, so a producer can narrow the same collection by sound or performance metadata. |

Afterbounce gives each track a sleeve drawn from its first mix’s amplitude peaks. A stable color and line pattern identify that track throughout its revisions. The library puts work queues in the side navigation and keeps the waveform, time-stamped notes, version selector and visualizer together in the selected track. The account control and library filters remain available on narrow screens.

A producer can load the synthetic Relay beat into the regular track form and its alternate mix into the revision form. Each choice fills unedited metadata and leaves the file and fields available for review before saving. Browser verification on a disposable library confirmed that loading the demo preserved a typed title, filled the tempo, key and mix name, and completed the ordinary upload. The same check opened an unresolved note on the first mix and switched to the current revision at the note’s eight-second position.


## Project navigation and guest imports

On December 1 we opened a musician’s public [untitled] project, peeled its cover and inspected the 120-track list. The artwork kept its identity while the interaction moved from the project to numbered track rows. Afterbounce uses each project’s earliest track sleeve on both the library shelf and the project header. Opening a row moves into a dedicated mix room. Returning from the visualizer restores the project and source mix. [Public reference project](https://untitled.stream/library/project/OGGMvXpn-UuViTAY_KdaG)

The guest import surface uses original sleeve artwork, a full-width audio drop target and short hover feedback. Desktop and phone checks led to a vertical ledger on narrow screens and explicit keyboard focus when drilling into a mix and returning. [Taste Skill](https://www.tasteskill.dev/)

Uppy reports successful and failed files separately and supports retrying individual files. Afterbounce uses that pattern in its existing audio scan queue. The producer can save playable files, inspect the first failed row, and see how many tracks reached the chosen collection. Completed rows stay in the receipt throughout recovery. [Uppy’s upload results and retries](https://uppy.io/docs/uppy/#upload)

## Choosing a visualizer look

Cascade’s reel shows a producer moving from a beat drop area to a grid of visual looks. Its Portraits page describes previewing beat-reactive vertical videos before export. Seeing the choices together makes it easier to decide what suits a track. [Original reel](https://www.instagram.com/reel/DgY8F-XBaYv/) · [Cascade](https://getcascade.net/)

Afterbounce’s three motion-style buttons each show the same illustrative audio frame, drawn by the app’s own renderer in the selected palette. Choosing a style applies it to the current hook so the producer can hear and see it against the source mix. The stills draw only when the style or palette changes.


## Producer track sheet

A track row brings the latest recording, producer approval, and unresolved feedback together. The waveform uses the peaks saved with that recording. Opening a note cues the original mix at the reviewer’s timestamp. On a phone, the listening controls and feedback sit directly below the title.

- The **audio/ui design** skill informed the order of controls and the play, seek, and focus states. Its Altair-16 sampler demonstrates how a control can identify the piece of audio it acts on. [Skill](https://github.com/ouestlabs/audio-ui/blob/main/skills/design/SKILL.md) · [Instrument demo](https://lab.audio-ui.dev/altair-16)
- The **UI Component Typography** skill informed the fixed-width digits in timestamps and mix numbers. Full track titles wrap, and expanded history gives long mix labels room. [Skill](https://github.com/jpoindexter/typography-skills/blob/main/skills/ui-component-typography/SKILL.md)
- **axe-core** checks the expanded sheet on a dark desktop and a light phone viewport in our browser tests. Keyboard, touch, audio identity, and focus restoration have separate interaction checks. [Accessibility engine](https://github.com/dequelabs/axe-core)

An earlier mix’s note has two listening paths. Opening the comment cues its source. **Hear latest at** plays the revision at the same time, if the revision reaches that point. Both library controls use the same player, so the producer hears one mix at a time. WaveformPlayer documents this shared-player pattern. Waveform Playlist’s browser-probes skill informed how we verify the shortcut by reading the audio element’s clock and checking the playing file. [Shared player](https://docs.waveformplayer.com/player/external-mode/) · [Browser-probes skill](https://github.com/naomiaro/waveform-playlist/blob/7799576d5141bcb55c57f23c75e572cdb5731c48/.claude/skills/browser-probes/SKILL.md)

## Project listening room

The producer turns on a project link explicitly. The room follows the saved sequence and plays the latest recording for each track. SoundCloud’s private-playlist sharing informed the choice to keep the link independent of the producer’s public profile and individual track links. [SoundCloud’s sharing guide](https://help.soundcloud.com/hc/en-us/articles/115003450427-Sharing-a-private-track-or-playlist-within-SoundCloud)

Media Chrome’s MIT-licensed audio-player example shows how a single audio element can support several playback controls. Afterbounce reuses its track-sheet waveform, play button, keyboard controls and device playback so that the sound and controls work the same way in both views. A listener’s first Play starts the sequence. Each completed track checks the current project order before advancing. [Media Chrome audio player](https://www.media-chrome.org/docs/en/audio-player) · [License](https://github.com/muxinc/media-chrome/blob/main/LICENSE)

Podlove Web Player’s option to share the current playhead informed the moment link. Afterbounce adds the track and mix identifiers so a timestamp stays attached to the recording the listener heard. The recipient can see the time and choose when to start playback. [Podlove’s player design](https://podlove.org/blog/podlove-web-player-2.0/)

## Comparing revisions

A producer can pause halfway through writing a note, audition an earlier bounce at the same passage, and return to the draft. A and B show the mix number alongside the producer’s label so two exports named “Rough bounce” remain distinguishable. The comparison reuses the library waveform, and its clock uses tabular digits.

Timbre’s shared timeline and optional RMS matching informed the listening controls. Each recording starts at its original level. When the producer chooses to match levels, the browser measures both files and attenuates the louder one during playback. The resulting gain applies only to this audition. [Timbre’s implementation and license](https://github.com/pnaaberi/timbre)
