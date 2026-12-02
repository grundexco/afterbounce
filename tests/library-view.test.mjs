import assert from "node:assert/strict";
import { test } from "node:test";
import { guestResetKey } from "../lib/producer-profile.mjs";
import {
  defaultView,
  readLibraryView,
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
  assert.equal(readLibraryView("guest", "project-two", "all"), defaultView);
  assert.equal(readLibraryView("guest", "project-one", "review"), defaultView);
  assert.equal(
    readLibraryView("another-producer", "project-one", "all"),
    defaultView,
  );
  clearLibraryViews("guest");
  assert.equal(readLibraryView("guest", "project-one", "all"), defaultView);
  assert.deepEqual(readLibraryView("producer", "project-one", "all"), filtered);
  rememberLibraryView("producer", "project-one", "all", defaultView);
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
