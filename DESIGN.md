# Afterbounce visualizer design

The visualizer turns a moment in a producer’s mix into a reusable visual treatment. Its central promise is continuity: reopening a saved visualizer restores the exact source audio, hook range, and appearance, even after the track receives a revision.

## Interaction and visual direction

The editor uses a preview, timeline, and inspector. The preview receives the largest area; hook selection sits directly beneath it; appearance controls occupy a compact side column. This keeps the relationship between sound, timing, and image visible while editing.

- **Choose the moment.** Drag either range handle to trim, drag the selection to move it, or enter precise start/end seconds. The 15-second, 30-second, and full-mix presets provide starting points. Looping makes repeated listening part of selection rather than a separate task. Keyboard adjustments provide an alternative to dragging.
- **Shape the image.** Orbit, Ribbon, and Signal have different motion structures. Four restrained palettes, three aspect ratios, and one intensity control keep the initial decision set small. Titles and credits are progressively disclosed. The visuals are generated from the playing audio through Web Audio and Canvas, rather than an unrelated looping animation.
- **Preserve the source.** The source strip identifies the current or earlier mix. Saved visualizers remain discoverable from the track library across revisions. Save state is explicit, and the saved recipe references an immutable audio version rather than whichever version happens to be current.

The interface extends Afterbounce’s charcoal and sage language. The canvas carries the expressive motion; surrounding controls stay quiet. The composition uses spacing, type hierarchy, and dividers rather than repeated dashboard cards. System typography preserves the existing product preference, and reduced-motion handling plus the animation toggle keep the preview controllable.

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
