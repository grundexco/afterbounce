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
