import assert from "node:assert/strict";
import { test } from "node:test";
import { feedbackMixLabel, formatCueTime, formatNoteTime, reviewQueue } from "../lib/review-queue.mjs";

const cue = (id, time, body, resolved = false) => ({ id, time, body, author: "Riley", resolved });
const original = {
  id: "first",
  label: "Rough mix",
  bpm: 88,
  musical_key: "F minor",
  comments: [
    cue("b", 125.75, "Pull the snare back"),
    cue("a", 125.75, "Double chorus vocals"),
    cue("done", 1, "Add another harmony", 1),
    cue("intro", 0, "Tighten the intro"),
  ],
};
const current = {
  id: "second",
  label: "Car test",
  bpm: null,
  musical_key: "B major",
  comments: [cue("current", 4, "Sub is too loud")],
};
const newest = {
  id: "newest", title: "Tape 12", tags: "demo, Horns",
  current_version_id: current.id, versions: [original, current],
};
const older = {
  id: "older", title: "Tape 2", tags: "drums", current_version_id: "draft",
  versions: [{
    id: "draft", label: "Last print", bpm: 88, musical_key: "C major",
    comments: [cue("older", 42, "Raise the bass")],
  }],
};
const tracks = [newest, older];
const matches = (options) => reviewQueue(tracks, options).map(({ note }) => note.id);

test("repeated feedback source names use stable numbers from the whole mix history", () => {
  const first = { id: "a", label: "Rough bounce" };
  const second = { id: "b", label: "Instrumental" };
  const third = { id: "c", label: "Rough bounce" };
  const versions = [third, second, first];
  assert.equal(feedbackMixLabel(versions, first), "Rough bounce · Mix 1");
  assert.equal(feedbackMixLabel(versions, second), "Instrumental");
  assert.equal(feedbackMixLabel(versions, third), "Rough bounce · Mix 3");
  const newHistory = [{ id: "d", label: "Rough bounce" }, ...versions];
  assert.equal(feedbackMixLabel(newHistory, { ...third }), "Rough bounce · Mix 3");
});

test("a numbered mix name only gains its ordinal when the words differ", () => {
  const first = { id: "one", label: "Mix 2" }, second = { id: "two", label: "Mix 2" };
  assert.equal(feedbackMixLabel([second, first], first), "Mix 2 · Mix 1");
  assert.equal(feedbackMixLabel([second, first], second), "Mix 2");
});

test("open cues retain their exact source and deterministic order without changing the library", () => {
  const before = structuredClone(tracks);
  const rows = reviewQueue(tracks);
  assert.deepEqual(rows.map(({ note }) => note.id), ["current", "intro", "a", "b", "older"]);
  assert.equal(rows[3].track, newest);
  assert.equal(rows[3].mix, original);
  assert.equal(rows[3].note, original.comments[0]);
  assert.deepEqual(tracks, before);
});

test("Needs review searches the displayed cue and its own mix metadata", () => {
  assert.deepEqual(matches({ query: " RILEY  tape ROUGH horns 88 bpm f minor 2:05 Snare " }), ["b"]);
  assert.deepEqual(matches({ query: "Snare Car test" }), []);
  assert.deepEqual(matches({ query: "Snare B major" }), []);
  assert.deepEqual(matches({ query: "harmony" }), []);
  assert.deepEqual(matches({ query: "0:00" }), ["intro"]);
  assert.equal(formatCueTime(59.999), "0:59");
  assert.equal(formatCueTime(60), "1:00");
});

test("note labels distinguish fractional cues and search preserves their exact source times", () => {
  const values = [3, 3.2, 3.8, 59.999, 60.01];
  const notes = values.map(time => cue(String(time), time, "Hit"));
  const source = { ...newest, versions: [{ ...current, comments: notes }] };
  assert.deepEqual(values.map(formatNoteTime), ["0:03", "0:03.20", "0:03.80", "1:00", "1:00.01"]);
  const search = query => reviewQueue([source], { query }).map(({ note }) => note.time);
  assert.deepEqual(search("0:03.80"), [3.8]);
  assert.deepEqual(search("0:03"), [3, 3.2, 3.8]);
  assert.deepEqual(search("1:00"), [59.999, 60.01]);
  assert.deepEqual(search("0:59"), [59.999]);
});

test("review sorts use source tempo or numeric track title and preserve tied cue order", () => {
  assert.deepEqual(matches({ sort: "tempo" }), ["intro", "a", "b", "older", "current"]);
  assert.deepEqual(matches({ sort: "title" }), ["older", "current", "intro", "a", "b"]);
  assert.deepEqual(matches({ sort: "tempo", tagFilter: " HORNS " }), ["intro", "a", "b", "current"]);
  assert.deepEqual(matches({ tagFilter: "horn" }), []);
});

test("the queue skips a current mix with no open cues and empties after the last resolution", () => {
  const [track] = structuredClone(tracks);
  track.versions.find((mix) => mix.id === current.id).comments[0].resolved = true;
  assert.deepEqual(reviewQueue([track]).map(({ mix }) => mix.id), ["first", "first", "first"]);
  for (const mix of track.versions) for (const note of mix.comments) note.resolved = 1;
  assert.deepEqual(reviewQueue([track]), []);
});
