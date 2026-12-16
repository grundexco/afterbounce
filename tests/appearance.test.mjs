import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  appearance,
  applyAppearance,
  initialAppearanceScript,
} from "../lib/appearance.mjs";
import { workspaceDestination } from "../lib/supabase/destination.js";

test("saved palettes apply at first paint and validate stored values", () => {
  for (const prefs of [
    { palette: "amber", motion: "reduce" },
    { palette: "constructor", motion: "bogus" },
    null,
  ]) {
    const root = { dataset: {} };
    runInNewContext(initialAppearanceScript, {
      localStorage: { getItem: () => JSON.stringify(prefs) },
      document: { documentElement: root },
    });
    assert.equal(root.dataset.theme || "fern", appearance(prefs).palette);
    assert.equal(root.dataset.motion || "system", appearance(prefs).motion);
    applyAppearance(prefs, root);
    assert.equal(root.dataset.theme, appearance(prefs).palette);
  }
});
test("first visits use light and saved modes agree before and after hydration", () => {
  const cases = [
    [null, true, "light"],
    [null, false, "light"],
    [{ palette: "amber", motion: "reduce" }, false, "light"],
    [{ mode: "invalid" }, false, "light"],
    [{ mode: "light" }, false, "light"],
    [{ mode: "dark" }, true, "dark"],
    [{ mode: "system" }, true, "light"],
    [{ mode: "system" }, false, "dark"],
  ];
  for (const [preferences, deviceLight, expected] of cases) {
    const root = { dataset: {} };
    runInNewContext(initialAppearanceScript, {
      localStorage: { getItem: () => JSON.stringify(preferences) },
      matchMedia: () => ({ matches: deviceLight }),
      document: { documentElement: root },
    });
    const afterHydration = { dataset: {} };
    applyAppearance(preferences, afterHydration, deviceLight);
    assert.equal(root.dataset.mode, expected);
    assert.deepEqual(root.dataset, afterHydration.dataset);
  }
});

test("unreadable preferences get the same first paint as a fresh browser", () => {
  for (const getItem of [() => "{", () => { throw new Error("Storage is unavailable"); }]) {
    const root = { dataset: {} };
    runInNewContext(initialAppearanceScript, {
      localStorage: { getItem },
      document: { documentElement: root },
    });
    assert.deepEqual(root.dataset, { mode: "light", modePreference: "light", theme: "fern", motion: "system" });
  }
});

test("profile and recognized settings routes survive a sign-in round trip", () => {
  for (const path of [
    "/profile",
    "/settings/appearance",
    "/settings/links",
    "/settings/account?reset=1",
    "/settings/subscription",
  ])
    assert.equal(workspaceDestination(path), path);
  assert.equal(workspaceDestination("/settings/other"), "/");
});
