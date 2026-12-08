import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanReviews,
  gestureAt,
  groupOf,
  initialConfig,
  nearestRise,
  reviewText,
  reviewSet,
  sampleLabels,
  sampleURL,
  stereoWidth,
  validIdea,
} from "../app/lab/lab-core.mjs";
import {
  compareSlices,
  filmSlices,
  kitList,
  matchGain,
  snapshot,
  updateCampaign,
  variation,
} from "../app/lab/workflow-model.mjs";

test("lab deep links use bounded ideas, stage compositions and public excerpts", () => {
  for (const input of [0, -1, 85, 1.2, undefined, "oops"]) assert.equal(validIdea(input), 1);
  for (let i = 1; i <= 84; i++) {
    const config = initialConfig(i);
    assert.equal(validIdea(String(i)), i);
    assert.ok(groupOf(i).first <= i && groupOf(i).last >= i);
    if (i >= 45) assert.equal(config.look, i);
    else assert.ok(config.look >= 1 && config.look <= 14);
    assert.equal(config.source, "revision");
    if (i >= 45) assert.equal(config.intensity, 0.85);
  }
  assert.equal(new Set(Object.keys(sampleLabels).map(sampleURL)).size, 4);
  assert.equal(initialConfig(2).intensity, 0.7);
  assert.equal(initialConfig(38).intensity, 0.6);
});

test("round two exports point back to the revisions and only include the reviewed set", () => {
  const notes = { 9: { note: "New timing\nKeep this" }, 3: { vote: "Keep", note: "Outside selection" } };
  const md = reviewText(notes, [{ id: 9, name: "CRT" }], reviewSet("remix"));
  assert.match(md, /Round 2/);
  assert.match(md, /Notes without a decision[\s\S]*idea=9&set=remix — New timing\nKeep this/);
  assert.doesNotMatch(md, /Outside selection/);
});

test("round three has its own 19-look sequence, links and 85% defaults", () => {
  const third = reviewSet("round3");
  assert.equal(third.ids.length, 19);
  assert.equal(new Set(third.ids).size, 19);
  assert.equal(reviewSet("round3", 79), null);
  assert.equal(reviewSet("remix", 79).round, 2);
  assert.equal(reviewSet("unknown"), null);
  for (const id of third.ids) {
    assert.equal(reviewSet("round3", id), third);
    assert.equal(initialConfig(id).look, id);
    assert.equal(initialConfig(id).intensity, 0.85);
  }
  const md = reviewText({ 66: { vote: "Maybe", note: "test jump" } }, [{ id: 66, name: "Pond" }], third);
  assert.match(md, /Round 3/);
  assert.match(md, /idea=66&set=round3 — test jump/);
  assert.doesNotMatch(md, /set=remix/);
});

test("review export keeps undecided notes and drops unexpected fields, empty rows and invalid choices", () => {
  const drafts = {
    1: { vote: "Keep", note: "Love the trace", privateFile: "voice.wav" },
    2: { vote: "unknown", note: "a".repeat(1800) },
    3: { vote: "", note: "" },
    45: { vote: "Maybe", note: "Eye" },
    64: { vote: "Keep", note: "Light" },
    84: { vote: "Pass" },
    85: { vote: "Pass" },
  };
  const kept = cleanReviews(drafts);
  assert.deepEqual(Object.keys(kept), ["1", "2", "45", "64", "84"]);
  assert.equal(kept[2].note.length, 1200);
  const md = reviewText(kept, [
    { id: 1, name: "Trace" },
    { id: 2, name: "Paper" },
    { id: 45, name: "Velvet melt" },
    { id: 64, name: "Monolith" },
  ]);
  assert.match(md, /Keep[\s\S]*idea=1[\s\S]*Love the trace/);
  assert.match(md, /Notes without a decision[\s\S]*Paper/);
  assert.match(md, /Keep[\s\S]*idea=64.*Light[\s\S]*Maybe[\s\S]*idea=45.*Eye/);
  assert.doesNotMatch(md, /voice\.wav|unknown/);
});

test("mono, silence and opposite channels produce bounded stereo motion", () => {
  const left = [1, 0.2, -0.4];
  assert.equal(stereoWidth(left, left), 0);
  assert.equal(stereoWidth([0], [0]), 0);
  assert.equal(
    stereoWidth(
      left,
      left.map((v) => -v),
    ),
    1,
  );
  assert.equal(
    gestureAt(
      [
        { t: 2, v: 0 },
        { t: 6, v: 1 },
      ],
      3,
    ),
    0.25,
  );
  assert.equal(nearestRise([0, 0, 0.1, 0.92, 0.5], 3, 5), 3);
});

test("film and revision edits retain source order and bound shifted in-points", () => {
  assert.deepEqual(
    filmSlices(4).map((s) => s.source),
    Object.keys(sampleLabels),
  );
  assert.ok(matchGain("melody") > 1 && matchGain("revision") < 1);
  const shots = compareSlices(19, 19, 1);
  assert.equal(
    shots.reduce((s, c) => s + c.length, 0),
    6,
  );
  assert.ok(shots.every((c) => c.start + c.length <= 20));
  const clips = [
    { source: "original", start: 15 },
    { source: "original", start: 3 },
  ];
  const next = updateCampaign(clips, [0], 2);
  assert.equal(next[0].source, "revision");
  assert.equal(next[0].start, 16);
  assert.equal(next[1], clips[1]);
  assert.equal(clips[0].source, "original");
});

test("artist kits omit files and variations preserve locked composition and ink", () => {
  const config = {
    ...initialConfig(7),
    materialImage: { private: "photo" },
    ambitionShot: "clip",
    note: "private",
  };
  const kit = kitList([], "Test", config)[0];
  assert.equal(kit.artist, "Test");
  assert.equal(kit.look, 7);
  assert.equal(snapshot(config).materialImage, undefined);
  assert.doesNotMatch(JSON.stringify(kit), /photo|clip|private/);
  assert.deepEqual(Object.keys(variation(config, ["look", "accent"], 0)), ["intensity", "font"]);
});
