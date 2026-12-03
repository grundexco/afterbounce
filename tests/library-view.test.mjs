import assert from "node:assert/strict";
import { test } from "node:test";
import { guestResetKey } from "../lib/producer-profile.mjs";
import {
  defaultView,
  defaultLibraryView,
  readLibraryView,
  readTrackLayout,
  rememberTrackLayout,
  rememberLibraryView,
  clearLibraryViews,
} from "../lib/library-view.mjs";

class MemoryStorage {
  getItem(key) {
    return this[key] ?? null;
  }
  setItem(key, value) {
    this[key] = String(value);
  }
  removeItem(key) {
    delete this[key];
  }
}

function installStorage(t, name, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: storage,
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  });
}

const filtered = { query: "Kitchen", tagFilter: "demo", sort: "tempo" };

test("a returning producer sees their own project and collection filters", (t) => {
  installStorage(t, "sessionStorage", new MemoryStorage());
  installStorage(t, "localStorage", new MemoryStorage());
  rememberLibraryView("guest", "project-one", "all", filtered);
  rememberLibraryView("producer", "project-one", "all", filtered);
  assert.deepEqual(readLibraryView("guest", "project-one", "all"), filtered);
  assert.equal(readLibraryView("guest", "project-two", "all"), defaultLibraryView("project-two", "all"));
  assert.equal(readLibraryView("guest", "project-one", "review"), defaultView);
  assert.equal(
    readLibraryView("another-producer", "project-one", "all"),
    defaultLibraryView("project-one", "all"),
  );
  clearLibraryViews("guest");
  assert.equal(readLibraryView("guest", "project-one", "all"), defaultLibraryView("project-one", "all"));
  assert.deepEqual(readLibraryView("producer", "project-one", "all"), filtered);
  rememberLibraryView("producer", "project-one", "all", defaultLibraryView("project-one", "all"));
  assert.deepEqual(Object.keys(sessionStorage), []);
});

test("a guest reset in another tab invalidates even an unmounted library's saved filters", (t) => {
  installStorage(t, "sessionStorage", new MemoryStorage());
  installStorage(t, "localStorage", new MemoryStorage());
  rememberLibraryView("guest", "", "review", filtered);
  localStorage.setItem(guestResetKey, "new-library");
  assert.equal(readLibraryView("guest", "", "review"), defaultView);
  assert.deepEqual(Object.keys(sessionStorage), []);
});

test("invalid saved options and unavailable storage fall back to usable controls", (t) => {
  installStorage(t, "sessionStorage", new MemoryStorage());
  rememberLibraryView("producer", "", "all", {
    query: 5,
    tagFilter: {},
    sort: "unknown",
  });
  assert.deepEqual(readLibraryView("producer", "", "all"), defaultView);
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("Storage unavailable");
    },
  });
  assert.equal(readLibraryView("producer", "", "all"), defaultView);
  rememberLibraryView("producer", "", "all", filtered);
  clearLibraryViews("producer");
});

test("listening order is the project default and recent remains an explicit project preference", (t) => {
  installStorage(t, "sessionStorage", new MemoryStorage());
  installStorage(t, "localStorage", new MemoryStorage());
  const project = "project-one";
  assert.equal(readLibraryView("guest", project, "all").sort, "project");
  rememberLibraryView("guest", project, "all", { ...defaultView, query: "bass" });
  assert.deepEqual(readLibraryView("guest", project, "all"), { ...defaultView, query: "bass" });
  rememberLibraryView("guest", project, "all", defaultView);
  assert.equal(readLibraryView("guest", project, "all").sort, "recent");
  rememberLibraryView("guest", project, "all", defaultLibraryView(project, "all"));
  assert.deepEqual(Object.keys(sessionStorage), []);
  assert.equal(readLibraryView("guest", "", "all").sort, "recent");
  assert.equal(readLibraryView("guest", project, "review").sort, "recent");
});

test("track layout persists per producer while guest reset and blocked storage use the sheet", (t) => {
  installStorage(t, "localStorage", new MemoryStorage());
  rememberTrackLayout("guest", "list");
  rememberTrackLayout("producer", "list");
  assert.equal(readTrackLayout("guest"), "list");
  assert.equal(readTrackLayout("another-producer"), "sheet");
  localStorage.setItem(guestResetKey, "new-workspace");
  assert.equal(readTrackLayout("guest"), "sheet");
  assert.equal(readTrackLayout("producer"), "list");
  rememberTrackLayout("producer", "sheet");
  assert.equal(readTrackLayout("producer"), "sheet");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: null });
  assert.equal(readTrackLayout("guest"), "sheet");
  assert.doesNotThrow(() => rememberTrackLayout("guest", "list"));
});
