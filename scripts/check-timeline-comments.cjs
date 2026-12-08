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
    await listener.addInitScript(() => {
      localStorage.setItem("afterbounce.appearance.v1", JSON.stringify({ mode: "system" }));
      // The reviewer can switch sources and reload. Keep each one muted on CI.
      document.addEventListener("loadedmetadata", event => {
        if (event.target instanceof HTMLAudioElement) event.target.muted = true;
      }, true);
    });
    listener.setDefaultTimeout(engine === "webkit" ? 30000 : 10000);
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
    // On the 20-second demo, 1.8 s clears a 44px marker on desktop but groups on a phone.
    const specimens = [
      ["Start", 0, "Intro"], ["Kick", 9, "Shorten this kick."],
      ["Snare", 9, "Keep the snare."], ["Bass", 9.5, "Move the bass here."],
      ["Mara V.", 10.8, "A separate desktop cue. " + "Keep the release on the snare short enough for the next kick to come through clearly. ".repeat(3) + "Check it again on headphones."], ["Outro", duration, "Last frame"],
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
    const opening = timeline.getByRole("button", { name: "S · Hear Start’s note at 0:00" });
    const end = timeline.getByRole("button", { name: /^O · Hear Outro’s note at / });
    await opening.waitFor();
    await listener.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    const caption = timeline.getByRole("note", { name: "Comment at playhead" });
    const seek = listener.getByRole("slider", { name: "Playback position" });
    const play = listener.getByRole("button", { name: "Play", exact: true });
    const pause = listener.getByRole("button", { name: "Pause", exact: true });
    assert.equal(await caption.count(), 0);
    // A paused listener can read the timing and text before deciding to play.
    await seek.fill("9.5");
    await caption.getByText("Move the bass here.", { exact: true }).waitFor();
    assert.ok(await listener.locator("audio").evaluate(el => el.paused));
    const browse = timeline.getByRole("button", { name: "Browse 6 timeline notes" });
    await seek.fill("10.8");
    await caption.getByText("Mara V.", { exact: true }).waitFor();
    await browse.tap();
    const focusedRow = timeline.locator("button[data-cue]:focus");
    await focusedRow.getByText(specimens[4][2], { exact: true }).waitFor();
    assert.ok(await listener.locator("audio").evaluate(el => el.paused && Math.abs(el.currentTime - 10.8) < 0.01));
    await listener.keyboard.press("Escape");
    await browse.and(listener.locator(":focus")).waitFor();
    await seek.fill("6");
    await caption.waitFor({ state: "hidden" });
    await browse.tap();
    const rows = timeline.locator(".timeline-preview-list button[data-cue]");
    assert.equal(await rows.count(), 6);
    await rows.first().and(listener.locator(":focus")).waitFor();
    const listedTimes = await rows.locator("time").evaluateAll(times => times.map(time => time.dateTime));
    assert.deepEqual(listedTimes, specimens.map(([, time]) => `PT${time}S`));
    await rows.first().press("End");
    await rows.last().and(listener.locator(":focus")).waitFor();
    await rows.last().press("ArrowUp");
    await rows.nth(4).and(listener.locator(":focus")).waitFor();
    await listener.keyboard.press("Escape");
    await browse.and(listener.locator(":focus")).waitFor();
    assert.ok(await listener.locator("audio").evaluate(el => el.paused && el.currentTime === 6));

    await owner.reload();
    const ownerTimeline = owner.getByRole("region", { name: "Timeline comments" });
    await ownerTimeline.getByRole("button", { name: "Browse 6 timeline notes" }).click();
    await ownerTimeline.getByRole("button", { name: /Last frame/ }).click();
    const selected = owner.getByRole("region", { name: "Selected note" });
    await selected.getByText("Last frame", { exact: true }).waitFor();
    await selected.getByRole("button", { name: "Close selected note" }).click();
    await ownerTimeline.getByRole("button", { name: "Browse 6 timeline notes" }).and(owner.locator(":focus")).waitFor();

    await listener.locator("audio").evaluate(el => { el.playbackRate = 0.5; });
    await seek.fill("9");
    await play.click();
    await caption.getByText("Shorten this kick.", { exact: true }).or(caption.getByText("Keep the snare.", { exact: true })).waitFor();
    assert.equal(await caption.getByText("+1").count(), 1, "Simultaneous notes lost their count");
    for (const [mode, width] of [["dark", 390], ["light", 320]]) {
      await listener.setViewportSize({ width, height: 844 });
      await listener.emulateMedia({ colorScheme: mode });
      await listener.waitForFunction(expected => document.documentElement.dataset.mode === expected, mode);
      await seek.fill("9.5");
      await caption.getByText("Move the bass here.", { exact: true }).waitFor();
      const bubble = await caption.boundingBox();
      const wave = await seek.boundingBox();
      assert.ok(bubble.width < wave.width * 0.75, "Short comments should leave the waveform visible");
      assert.ok(bubble.x >= wave.x - 1 && bubble.x + bubble.width <= wave.x + wave.width + 1);
      assert.ok(await seek.evaluate((input, point) => document.elementFromPoint(point.x, point.y) === input,
        { x: bubble.x + bubble.width / 2, y: bubble.y + bubble.height / 2 }), "Caption intercepted waveform seeking");
    }
    await seek.fill("10.9");
    await caption.getByText(/^A separate desktop cue/).waitFor();
    assert.ok(await caption.locator(".timeline-caption-body").evaluate(el => el.scrollWidth > el.clientWidth));
    assert.ok(await listener.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await seek.fill("3");
    await caption.getByText("Intro", { exact: true }).waitFor();
    await seek.fill("6");
    await caption.waitFor({ state: "detached" });
    await seek.fill("9.5");
    await caption.waitFor();
    await cluster.hover();
    await timeline.getByText("Move the bass here.", { exact: true }).waitFor();
    assert.equal(await caption.count(), 0, "An automatic caption covered the manual preview");
    await listener.mouse.move(1, 1);
    await caption.waitFor();
    assert.equal(await timeline.locator(".timeline-preview").count(), 0, "A hover-only preview stayed pinned after leaving the rail");
    await pause.click();
    await seek.fill("0");
    await listener.locator("audio").evaluate(el => { el.playbackRate = 1; });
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
    const separate = timeline.getByRole("button", { name: "MV · Hear Mara V.’s note at 0:10.80" });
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
    // Wait for a rendered frame before requesting the second rapid resize.
    await listener.evaluate(() => new Promise(requestAnimationFrame));
    await listener.setViewportSize({ width: 320, height: 568 });
    if (engine === "webkit") await listener.screenshot();
    await cluster.waitFor();
    await seek.and(listener.locator(":focus")).waitFor();
    const sheetPage = await browser.newPage();
    await sheetPage.goto(origin.href);
    const row = sheetPage.getByRole("listitem", { name: track.title, exact: true })
      .filter({ has: sheetPage.locator("#library-row-" + trackId) });
    const rowCaption = row.getByRole("note", { name: "Comment at playhead" });
    await sheetPage.locator("audio").evaluate(el => { el.muted = true; });
    await row.getByRole("button", { name: "Play latest mix of " + track.title }).click();
    await row.getByRole("slider").fill("9.5");
    await rowCaption.getByText("Move the bass here.", { exact: true }).waitFor();
    await row.getByRole("button", { name: "Pause latest mix of " + track.title }).click();
    await rowCaption.waitFor({ state: "detached" });
    await sheetPage.close();
    const revisionAudio = await request.get(new URL("/demo/audio/revision", origin).href);
    const revisedMix = await upload(owner, await revisionAudio.body(), true);
    assert.notEqual(revisedMix, mix);
    await listener.reload();
    await listener.waitForFunction(id => document.querySelector("audio")?.currentSrc.includes(id), revisedMix);
    assert.equal(await timeline.count(), 0, "Earlier comments leaked onto the revision");
    const history = listener.getByRole("group", { name: "Mix history" });
    const permissions = await request.patch(api("tracks/" + trackId), { data: { allow_comments: false } });
    assert.ok(permissions.ok());
    await listener.reload();
    await history.getByRole("button").filter({ hasText: "6 notes" }).click();
    await browse.tap();
    await timeline.getByRole("button", { name: /Play from 0:00 Start Intro/ }).tap();
    assert.equal(await listener.getByRole("textbox", { name: "Comment", exact: true }).count(), 0);
    await listener.waitForFunction(id => {
      const el = document.querySelector("audio");
      return el && !el.paused && new URL(el.currentSrc).pathname.endsWith("/" + id) && el.currentTime < 1;
    }, mix);
    assert.deepEqual(errors, []);
    console.log("Passed paused scrub and playback comments, chronological browsing, keyboard and touch selection, focus return, listen-only permissions and original-mix replay.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
