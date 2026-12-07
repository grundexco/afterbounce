import assert from "node:assert/strict";
import { test } from "node:test";
import { clearLibraryViews } from "../lib/library-view.mjs";
import { guestResetKey } from "../lib/producer-profile.mjs";
import {
  readSettingsReturn, saveSettingsReturn, settingsReturnId, workspaceReturnHref, workspaceResumePlace,
} from "../lib/settings-return.mjs";

class Storage {
  getItem(key) { return this[key] ?? null; }
  setItem(key, value) { this[key] = String(value); }
  removeItem(key) { delete this[key]; }
}

function useStorage(t, name, value = new Storage()) {
  const old = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, name, old);
    else delete globalThis[name];
  });
}

test("a tab can return from preferences to the exact mix, cue and playhead", (t) => {
  useStorage(t, "sessionStorage");
  useStorage(t, "localStorage");
  const origin = { folder: "p", view: "all", trackId: "beat", noteId: "eq" };
  const mix = { project: "p", track: "beat", mix: "v1", note: "eq", fromMix: "v2", time: 12.75 };
  const token = saveSettingsReturn("guest", { ...mix, sheetOrigin: { ...origin, body: "private" }, title: "private" });
  assert.equal(settingsReturnId(token), token);
  const saved = readSettingsReturn("guest", token);
  assert.deepEqual(saved, { ...mix, view: "all", sheetOrigin: origin, reviewRow: null, sheetPreview: null });
  assert.equal(workspaceReturnHref("guest", saved), "/try?project=p&track=beat&mix=v1&note=eq&fromMix=v2");
  assert.equal(workspaceReturnHref("producer", saved), "/?project=p&track=beat&mix=v1&note=eq&fromMix=v2");
  assert.ok(!Object.values(sessionStorage).join("").includes("private"));
});

test("preview and review-row positions survive only in their applicable view", (t) => {
  useStorage(t, "sessionStorage");
  const preview = { trackId: "beat", mixId: "v2", time: 0 };
  const token = saveSettingsReturn("local", { sheetPreview: preview, reviewRow: "note", view: "all" });
  assert.deepEqual(readSettingsReturn("local", token).sheetPreview, preview);
  assert.equal(readSettingsReturn("local", token).reviewRow, null);
  const next = saveSettingsReturn("local", { track: "beat", mix: "v1", view: "review", reviewRow: "note", time: -3, sheetPreview: preview });
  const saved = readSettingsReturn("local", next);
  assert.equal(saved.reviewRow, "note");
  assert.equal(saved.sheetPreview, null);
  assert.equal(saved.time, null);
  assert.equal(workspaceReturnHref("local", saved), "/?view=review&track=beat&mix=v1");
});

test("the latest visit is isolated by owner and invalidated on guest reset or sign-out", (t) => {
  useStorage(t, "sessionStorage");
  useStorage(t, "localStorage");
  const first = saveSettingsReturn("guest", { project: "one" });
  const second = saveSettingsReturn("guest", { project: "two" });
  const producer = saveSettingsReturn("producer", { project: "album" });
  assert.equal(readSettingsReturn("guest", first), null);
  assert.equal(readSettingsReturn("producer", second), null);
  assert.equal(readSettingsReturn("guest", producer), null);
  localStorage.setItem(guestResetKey, "next-guest-library");
  assert.equal(readSettingsReturn("guest", second), null);
  assert.equal(readSettingsReturn("producer", producer).project, "album");
  clearLibraryViews("producer");
  assert.equal(readSettingsReturn("producer", producer), null);
});

test("incomplete routes and inaccessible storage fall back to the relevant library", (t) => {
  useStorage(t, "sessionStorage", null);
  assert.equal(saveSettingsReturn("local", { project: "sketches" }), null);
  assert.equal(readSettingsReturn("local", crypto.randomUUID()), null);
  assert.equal(settingsReturnId(["invalid"]), null);
  assert.equal(workspaceReturnHref("guest", { mix: "one", note: "eq", view: "other" }), "/try");
  assert.equal(workspaceReturnHref("producer", { project: "/external", start: "upload" }), "/");
});

test("a replay restores the clock only for a matching visit, source and owner", (t) => {
  useStorage(t, "sessionStorage");
  const token = saveSettingsReturn("local", { project: "p", track: "t", mix: "old", time: 3.25 });
  const query = new URLSearchParams({ resume: token, project: "p", track: "t", mix: "old" });
  assert.equal(workspaceResumePlace("local", query).time, 3.25);
  assert.equal(workspaceResumePlace("other", query).time, null);
  query.set("mix", "new");
  assert.equal(workspaceResumePlace("local", query).mix, "new");
  assert.equal(workspaceResumePlace("local", query).time, null);
  assert.equal(workspaceResumePlace("local", new URLSearchParams({ resume: token })).time, 3.25);
});
