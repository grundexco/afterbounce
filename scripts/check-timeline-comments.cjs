// Run against a disposable local producer server. Fixtures use only the built-in demo audio.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright-core");
const { upload } = require("./check-mix-approval.cjs");

async function main() {
  const origin = new URL(process.argv[2] || "http://127.0.0.1:3260");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname));
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, webkit }[engine]).launch();
  try {
    const owner = await browser.newPage();
    const listener = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    listener.setDefaultTimeout(10000);
    const errors = [];
    listener.on("pageerror", error => errors.push(error.message));
    await owner.goto(origin.href);
    const media = await owner.request.get(new URL("/demo/audio/original", origin).href);
    const mix = await upload(owner, await media.body(), false);
    const trackId = new URL(owner.url()).searchParams.get("track");
    const request = owner.request;
    const api = path => new URL("/api/" + path, origin).href;
    const track = await (await request.get(api("tracks/" + trackId))).json();
    const duration = track.versions.find(version => version.id === mix).duration;
    const specimens = [
      ["Start", 0, "Intro"], ["Kick", 9, "Shorten this kick."],
      ["Snare", 9, "Keep the snare."], ["Bass", 9.5, "Move the bass here."],
      ["Resize", 10.4, "A separate desktop cue."], ["Outro", duration, "Last frame"],
    ];
    for (const [author, time, body] of specimens) {
      const saved = await request.post(api("versions/" + mix + "/comments"), { data: { author, time, body } });
      assert.ok(saved.ok());
    }
    const shared = await request.post(api("tracks/" + trackId + "/share"), { data: { enabled: true } });
    const { share_token } = await shared.json();
    assert.ok(share_token);
    await listener.goto(new URL("/share/" + share_token, origin).href);
    const timeline = listener.getByRole("region", { name: "Timeline comments" });
    const cluster = timeline.getByRole("button", { name: "4 timeline notes near 0:09" });
    const opening = timeline.getByRole("button", { name: "Hear Start’s note at 0:00" });
    const end = timeline.getByRole("button", { name: /^Hear Outro’s note at / });
    await opening.waitFor();
    await listener.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    await opening.focus();
    await timeline.getByText("Intro", { exact: true }).waitFor();
    await opening.press("ArrowRight");
    await cluster.and(listener.locator(":focus")).waitFor();
    assert.equal(await timeline.locator("button[data-cue]").count(), 4);
    await cluster.press("ArrowDown");
    assert.ok(await listener.locator(":focus").getAttribute("data-cue"));
    await listener.keyboard.press("Escape");
    await cluster.and(listener.locator(":focus")).waitFor();
    assert.equal(await timeline.locator("button[data-cue]").count(), 0);
    await end.hover();
    await timeline.getByText("Last frame", { exact: true }).waitFor();
    assert.ok(await listener.locator("audio").evaluate(el => el.paused && el.currentTime === 0));

    await cluster.tap();
    const bass = timeline.getByRole("button", { name: /Move the bass here/ });
    await bass.tap();
    await listener.waitForFunction(expected => {
      const el = document.querySelector("audio");
      return el && !el.paused && Math.abs(el.currentTime - 9.5) < .45 && new URL(el.currentSrc).pathname.endsWith("/" + expected);
    }, mix);
    await listener.getByRole("button", { name: "Pause", exact: true }).tap();
    assert.equal(await listener.getByRole("link", { name: /make visualizer/i }).count(), 0,
      "Selecting a listener note must not expose producer studio actions");
    const seek = listener.getByRole("slider", { name: "Playback position" });
    const range = await seek.boundingBox(), lane = await timeline.locator(".timeline-note-rail").boundingBox();
    assert.ok(range.y + range.height <= lane.y + 1, "Note targets overlap the seek range");
    await seek.fill("8");
    assert.equal(await listener.locator("audio").evaluate(el => el.currentTime), 8);
    await end.tap();
    await listener.waitForFunction(() => {
      const el = document.querySelector("audio");
      return el?.paused && Math.abs(el.currentTime - el.duration) < .01;
    });
    await listener.setViewportSize({ width: 844, height: 390 });
    await end.focus();
    await end.press("Home");
    await opening.and(listener.locator(":focus")).waitFor();
    assert.ok(await listener.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await listener.setViewportSize({ width: 1440, height: 900 });
    const separate = timeline.getByRole("button", { name: "Hear Resize’s note at 0:10.40" });
    await separate.focus();
    await listener.setViewportSize({ width: 320, height: 568 });
    await cluster.and(listener.locator(":focus")).waitFor();
    await cluster.press("ArrowDown");
    const resizeRow = timeline.getByRole("button", { name: /A separate desktop cue/ });
    await resizeRow.focus();
    await listener.setViewportSize({ width: 1440, height: 900 });
    await separate.waitFor();
    await resizeRow.and(listener.locator(":focus")).waitFor();
    await seek.focus();
    await listener.setViewportSize({ width: 320, height: 568 });
    await cluster.waitFor();
    await seek.and(listener.locator(":focus")).waitFor();
    const revisionAudio = await request.get(new URL("/demo/audio/revision", origin).href);
    const revisedMix = await upload(owner, await revisionAudio.body(), true);
    assert.notEqual(revisedMix, mix);
    await listener.reload();
    await listener.waitForFunction(id => document.querySelector("audio")?.currentSrc.includes(id), revisedMix);
    assert.equal(await timeline.count(), 0, "Earlier comments leaked onto the revision");
    const history = listener.getByRole("group", { name: "Mix history" });
    await history.getByRole("button").filter({ hasText: "6 notes" }).click();
    await opening.click();
    await listener.waitForFunction(id => {
      const el = document.querySelector("audio");
      return el && !el.paused && new URL(el.currentSrc).pathname.endsWith("/" + id) && el.currentTime < 1;
    }, mix);
    assert.deepEqual(errors, []);
    console.log("Passed timeline grouping, keyboard and touch preview, source-bound replay, endpoint controls and seek geometry.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
