import assert from "node:assert/strict";
import test from "node:test";
import {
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
