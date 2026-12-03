import assert from "node:assert/strict";
import test from "node:test";
import {
  authDestination,
  confirmationDestination,
  onboardingPath,
  workspaceDestination,
  workspacePath,
} from "../lib/supabase/destination.js";
import { hasPublicConfig, isHostedMode } from "../lib/supabase/config.js";

test("hosted environments cannot fall back to the private Mac library", (t) => {
  for (const name of [
    "VERCEL",
    "AFTERBOUNCE_MODE",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ]) {
    const old = process.env[name];
    t.after(() =>
      old === undefined ? delete process.env[name] : (process.env[name] = old),
    );
    delete process.env[name];
  }
  assert.equal(isHostedMode(), false);
  process.env.VERCEL = "1";
  assert.equal(isHostedMode(), true);
  assert.equal(hasPublicConfig(), false);
  delete process.env.VERCEL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
  assert.equal(isHostedMode(), true);
  assert.equal(hasPublicConfig(), false);
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "example";
  assert.equal(hasPublicConfig(), true);
});

test("authentication returns to a recognized workspace destination", () => {
  const mix = "b4c8ee73-26eb-49ec-a07f-ce7b60c6eace";
  const saved = workspacePath("/visualizer/" + mix, {
    recipe: "recipe-id",
    tracking: "other",
  });
  assert.equal(
    workspaceDestination(saved),
    "/visualizer/" + mix + "?recipe=recipe-id",
  );
  const cue = workspacePath("/visualizer/" + mix, { note: "original-note", project: "album" });
  assert.equal(cue, "/visualizer/" + mix + "?project=album&note=original-note");
  assert.equal(new URL(onboardingPath(cue), "http://localhost").searchParams.get("next"), cue);
  for (const key of ["returnRecipe", "returnNote"]) {
    const studio = workspacePath("/visualizer/" + mix, { recipe: "saved", [key]: "origin" });
    assert.equal(studio, "/visualizer/" + mix + "?recipe=saved&" + key + "=origin");
    assert.equal(new URL(onboardingPath(studio), "http://localhost").searchParams.get("next"), studio);
  }
  const handoff = workspacePath("/visualizer/" + mix, { fromRecipe: "source", returnRecipe: "tile", returnMix: "earlier" });
  assert.equal(handoff, "/visualizer/" + mix + "?fromRecipe=source&returnRecipe=tile&returnMix=earlier");
  assert.equal(workspaceDestination(handoff), handoff);
  assert.equal(workspaceDestination("/account"), "/account");
  for (const value of [
    undefined,
    "//example.com",
    "/api/library",
    "https://example.com",
    "/login",
  ]) {
    assert.equal(workspaceDestination(value), "/");
  }
});

test("first-run onboarding preserves workspace destinations and prevents loops", () => {
  const next = "/?track=t1&mix=m1";
  assert.equal(onboardingPath("/"), "/onboarding");
  const firstRun = new URL(onboardingPath(next), "http://localhost");
  assert.equal(firstRun.pathname, "/onboarding");
  assert.equal(firstRun.searchParams.get("next"), next);
  assert.equal(firstRun.searchParams.has("replay"), false);
  assert.equal(workspaceDestination("/onboarding"), "/");
  assert.equal(onboardingPath("https://example.com"), "/onboarding");
});

test("guest copy returns to the selected track and mix after sign-in, signup, and onboarding", () => {
  const id = "b4c8ee73-26eb-49ec-a07f-ce7b60c6eace";
  const mix = "11111111-2222-4333-8444-555555555555";
  const base = "/guest-copy/" + id;
  const next = base + "?mix=" + mix;
  const origin = "https://afterbounce.example";
  assert.equal(authDestination(next), next);
  assert.equal(workspaceDestination(next + "&accountId=untrusted"), next);
  assert.equal(workspaceDestination(base + "?mix=bad"), base);
  assert.equal(workspaceDestination(next + "&mix=" + id), base);
  assert.equal(new URL(onboardingPath(next), origin).searchParams.get("next"), next);
  assert.equal(confirmationDestination(origin + "/auth/callback?next=" + encodeURIComponent(next), origin), next);
  for (const path of ["/guest-copy/", "/guest-copy/bad-id", base + "/extra", "//other.example" + next])
    assert.equal(authDestination(path), "/");
});

test("explicit welcome replay survives sign-in with a safe return destination", () => {
  const replay = onboardingPath("/?track=t1", true);
  assert.equal(authDestination(replay), replay);
  assert.equal(
    authDestination("/onboarding?replay=1&next=https://example.com"),
    "/onboarding?replay=1",
  );
  assert.equal(
    authDestination("/onboarding?replay=1&next=/onboarding"),
    "/onboarding?replay=1",
  );
  assert.equal(authDestination("//example.com/onboarding?replay=1"), "/");
  assert.equal(authDestination("/onboarding"), "/");
  assert.equal(authDestination("/account?reset=1"), "/account?reset=1");
});

test("cross-device confirmations return to the original same-site workspace location", () => {
  const origin = "https://afterbounce.example";
  const next = "/?track=abc&mix=rev2";
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", next);
  assert.equal(confirmationDestination(callback.href, origin), next);
  for (const value of [
    null,
    "broken",
    "https://other.example/auth/callback?next=/profile",
    origin + "/other?next=/account",
    origin + "/auth/callback?next=//other.example",
  ]) {
    assert.equal(confirmationDestination(value, origin), "/");
  }
});
