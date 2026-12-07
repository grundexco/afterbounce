import test from "node:test";
import assert from "node:assert/strict";
import { replayBackLabel, replayReturnHref } from "../lib/welcome-return.mjs";
import { onboardingPath, workspaceDestination } from "../lib/supabase/destination.js";
import { workspaceResumePlace, workspaceReturnHref } from "../lib/settings-return.mjs";

test("a replay preserves the source and labels its exit without a stored visit", () => {
  const next = workspaceReturnHref("local", {project:"p", view:"shared", track:"t", mix:"earlier", note:"cue"});
  const guide = new URL(onboardingPath(next,true), "https://afterbounce.invalid");
  assert.equal(guide.searchParams.get("replay"), "1");
  assert.equal(workspaceDestination(guide.searchParams.get("next")), "/?project=p&view=shared&track=t&mix=earlier&note=cue");
  assert.equal(replayBackLabel(next), "mix");
});
test("the replay exit names library and project views and falls back for invalid destinations", () => {
  for (const [path, label] of [["/", "library"], ["/?project=p", "project"], ["/?view=shared","shared tracks"],
    ["/?view=review", "Needs review"], ["/profile","workspace"], ["https://other.example","library"]]) {
    assert.equal(replayBackLabel(path), label);
  }
});

test("the pre-hydration exit carries an explicit mix even if its stored visit has expired", () => {
  const token = "11111111-1111-4111-8111-111111111111";
  const next = "/?project=p&track=t&mix=v1";
  const link = replayReturnHref(next, token);
  assert.equal(link, next + "&resume=" + token);
  const place = workspaceResumePlace("local", new URL(link, "https://afterbounce.invalid").searchParams);
  assert.equal(workspaceReturnHref("local", place), next);
  assert.equal(place.time, null);
  assert.equal(replayReturnHref(next, "invalid"), next);
  assert.equal(replayReturnHref("/profile", token), "/profile");
});
