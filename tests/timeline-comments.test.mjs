import assert from "node:assert/strict";
import { test } from "node:test";
import { groupTimelineComments, markerSize } from "../lib/timeline-comments.mjs";

test("a note keeps its time and identity when neighboring markers share a touch target", () => {
  const notes = [
    { id: "b", time: 5 }, { id: "a", time: 5 }, { id: "end", time: 10 },
    { id: "c", time: 5.6 }, { id: "start", time: 0 },
  ];
  const narrow = groupTimelineComments(notes, 10, 280);
  assert.deepEqual(narrow.map(group => group.notes.map(note => note.id)), [["start"], ["a", "b", "c"], ["end"]]);
  assert.equal(narrow[1].notes[2], notes[3]);
  assert.deepEqual(notes.map(note => note.id), ["b", "a", "end", "c", "start"]);
  const wide = groupTimelineComments(notes, 10, 900);
  assert.deepEqual(wide.map(group => group.notes.length), [1, 2, 1, 1]);
  for (let i = 1; i < wide.length; i++) assert.ok(wide[i].x - wide[i - 1].x >= markerSize);
  assert.equal(wide[0].x, markerSize / 2);
  assert.equal(wide.at(-1).x, 900 - markerSize / 2);
});

test("short recordings and a lane narrower than one target keep both edges reachable", () => {
  const notes = [{ id: "one", time: 0 }, { id: "two", time: .005 }];
  assert.deepEqual(groupTimelineComments(notes, .005, 29), [{ x: 14.5, notes }]);
  assert.deepEqual(groupTimelineComments(notes, 0, 100), []);
  assert.deepEqual(groupTimelineComments(notes, .005, 0), []);
});
