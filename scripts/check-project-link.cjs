// Run against an isolated local producer workspace. Hosted QA supplies its own disposable sign-in.
const assert = require("node:assert/strict");
const { chromium, firefox, webkit } = require("playwright-core");
const { createSampleProject } = require("./check-project-order.cjs");

const button = (root, name) => root.getByRole("button", { name, exact: true });

async function copyPlayingMoment(listener, track, roomUrl) {
  const start = 4.6;
  const seek = listener.getByRole("slider", { name: "Seek latest mix of " + track.title });
  await seek.fill(String(start));
  await listener.waitForFunction(at => document.querySelector("audio").currentTime >= at - .05 && document.querySelector("audio").currentTime < at + 1, start);
  // Capture the link delivered to the clipboard without writing to the developer's system clipboard.
  await listener.evaluate(() => Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async text => { window.copiedProjectMoment = text; } },
  }));
  await button(listener, "Copy link to this moment").click();
  const copied = new URL(await listener.evaluate(() => window.copiedProjectMoment));
  assert.equal(copied.origin + copied.pathname, roomUrl.origin + roomUrl.pathname);
  assert.equal(copied.search, "");
  const cue = new URLSearchParams(copied.hash.slice(1));
  assert.equal(cue.get("track"), track.id);
  assert.equal(cue.get("mix"), track.version_id);
  const seconds = Number(cue.get("t"));
  const clock = await listener.locator("audio").evaluate(el => ({ time: el.currentTime, paused: el.paused }));
  assert.ok(!clock.paused, "Copying the moment paused the recording");
  assert.ok(seconds >= start - .1 && seconds <= clock.time + .1 && clock.time - seconds < 1);
  return { url: copied.href, seconds };
}

async function checkReceivedMoment(listener, moment, track) {
  const recipient = await listener.context().browser().newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    const media = [];
    recipient.on("request", req => {
      const path = new URL(req.url()).pathname;
      if (path.startsWith("/api/shared-projects/") && path.includes("/audio/")) media.push(path);
    });
    await recipient.goto(moment.url);
    const play = button(recipient, "Play latest mix of " + track.title);
    await play.and(recipient.locator(":focus")).waitFor();
    const seek = recipient.getByRole("slider", { name: "Seek latest mix of " + track.title });
    assert.equal(Number(await seek.inputValue()), moment.seconds, "The cued waveform must show the copied playhead");
    assert.deepEqual(media, [], "Opening a moment requested audio before Play");
    assert.ok(await recipient.locator("audio").evaluate(el => el.paused && !el.getAttribute("src")));
    await recipient.evaluate(() => Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => { throw new DOMException("Clipboard unavailable", "NotAllowedError"); } },
    }));
    await button(recipient, "Copy link to this moment").tap();
    const manual = recipient.getByRole("textbox", { name: "Moment link", exact: true });
    assert.equal(await manual.inputValue(), moment.url);
    assert.deepEqual(media, [], "Copying a cued moment requested audio");
    await play.focus();

    // Measure where playback actually began, including with media metadata initially unavailable.
    await recipient.locator("audio").evaluate(el => {
      el.addEventListener("playing", () => { window.firstPlayingTime = el.currentTime; }, { once: true });
    });
    let allowAudio;
    const metadataGate = new Promise(resolve => { allowAudio = resolve; });
    const audioPath = "**/api/shared-projects/*/audio/*";
    await recipient.route(audioPath, async route => {
      await metadataGate;
      await route.continue();
    });
    try {
      await Promise.all([recipient.waitForRequest(audioPath), recipient.keyboard.press("Enter")]);
      assert.equal(await recipient.evaluate(() => window.firstPlayingTime), undefined);
    } finally {
      allowAudio();
    }
    await recipient.waitForFunction(() => Number.isFinite(window.firstPlayingTime));
    const heard = await recipient.evaluate(() => window.firstPlayingTime);
    assert.ok(Math.abs(heard - moment.seconds) < .5, "Expected " + moment.seconds + "s, first playback was at " + heard + "s");
    assert.ok(media.length && media.every(path => path.endsWith("/audio/" + track.version_id)));
  } finally {
    await recipient.close();
  }
}

async function checkProjectLink(owner, listener) {
  const base = new URL(owner.url()).origin;
  const titles = ["First light", "Room tone"];
  const name = "Work in progress";
  const { projectId, ids } = await createSampleProject(owner, name, titles);
  const share = button(owner, "Share project");
  const dialog = owner.getByRole("dialog");
  const link = dialog.getByRole("link", { name: "Open project player" });
  const create = button(dialog, "Create project link");
  const revoke = button(dialog, "Turn off project link");
  await share.click();
  await create.waitFor();
  const ownedProject = async () => (await (await owner.request.get(base + "/api/projects")).json()).find(p => p.id === projectId);
  assert.equal((await ownedProject()).share_token, null);
  await create.click();
  await link.waitFor();
  const href = await link.getAttribute("href");
  const url = new URL(href, base);
  const token = url.pathname.split("/").pop();
  const manifest = base + "/api/shared-projects/" + token;
  const audio = mix => manifest + "/audio/" + mix;
  await listener.goto(url.href);
  await listener.getByRole("heading", { name, exact: true }).waitFor();
  const read = async () => {
    const response = await listener.request.get(manifest);
    assert.equal(response.status(), 200);
    return (await response.json()).tracks;
  };
  const sequence = listener.getByRole("list", { name: "Project listening order" });
  const titlesInRoom = sequence.getByRole("heading", { level: 2 });
  assert.deepEqual(await titlesInRoom.allTextContents(), titles);
  const original = await read();
  assert.deepEqual(original.map(t => t.id), ids);
  for (const row of original) assert.deepEqual(Object.keys(row).sort(), ["duration", "id", "label", "peaks", "title", "version_id"]);
  assert.ok(await listener.locator("audio").evaluate(el => el.paused));
  const playFirst = button(listener, "Play latest mix of First light");
  await playFirst.focus();
  await listener.keyboard.press("Enter");
  await listener.waitForFunction(() => {
    const el = document.querySelector("audio");
    return el && !el.paused && el.currentTime > 0;
  });
  const moment = await copyPlayingMoment(listener, original[0], url);
  // A real ended event should advance inside the same player.
  await listener.locator("audio").evaluate(el => { el.currentTime = el.duration - .15; });
  await button(listener, "Pause latest mix of Room tone").waitFor();
  await listener.waitForFunction(() => !document.querySelector("audio").paused && document.querySelector("audio").currentTime > 0);
  assert.equal(await listener.locator("audio").count(), 1);
  await button(listener, "Pause latest mix of Room tone").click();
  await button(listener, "Play latest mix of Room tone").waitFor();

  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await button(owner, "Arrange tracks").click();
  await button(dialog, "Move Room tone earlier").click();
  await button(dialog, "Save order").click();
  await dialog.waitFor({ state: "hidden" });
  await checkReceivedMoment(listener, moment, original[0]);
  await button(owner, "Open track First light").click();
  await button(owner, "Upload revision").click();
  await button(dialog, "Use sample revision").click();
  await button(dialog, "Save new mix").click();
  await dialog.waitFor({ state: "hidden" });
  // This tab still shows the earlier version. The failed audio request must explain the change.
  await playFirst.click();
  await listener.getByRole("status").filter({ hasText: "The project changed" }).waitFor();
  assert.deepEqual(await titlesInRoom.allTextContents(), [titles[1], titles[0]]);
  await listener.goto("about:blank");
  await listener.goto(moment.url);
  const staleNotice = listener.getByRole("status").filter({ hasText: "This linked mix is no longer in this project." });
  await staleNotice.waitFor();
  const warning = await staleNotice.boundingBox();
  const list = await sequence.boundingBox();
  assert.ok(warning.y >= 0 && warning.y + warning.height <= list.y, "The stale-mix explanation belongs above the current recordings");
  assert.ok(warning.y + warning.height <= listener.viewportSize().height, "The stale-mix explanation must be visible on arrival");
  assert.ok(await listener.locator("audio").evaluate(el => el.paused && !el.getAttribute("src")));
  assert.equal(Number(await listener.getByRole("slider", { name: "Seek latest mix of First light" }).inputValue()), 0);
  const updated = await read();
  assert.deepEqual(updated.map(t => t.id), [ids[1], ids[0]]);
  assert.notEqual(updated[1].version_id, original[0].version_id);
  assert.equal((await listener.request.get(audio(original[0].version_id))).status(), 404);
  const range = await listener.request.get(audio(updated[1].version_id), { headers: { Range: "bytes=0-3" } });
  assert.equal(range.status(), 206);
  assert.equal((await range.body()).toString(), "RIFF");
  await playFirst.waitFor();
  assert.deepEqual(await titlesInRoom.allTextContents(), [titles[1], titles[0]]);
  const heard = await listener.request.get(audio(updated[1].version_id));
  const expected = await listener.request.get(base + "/demo/audio/revision");
  assert.equal(heard.status(), 200);
  assert.equal(expected.status(), 200);
  assert.ok((await heard.body()).equals(await expected.body()), "The project listener received the wrong revision");
  await listener.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  for (const [width, height, colorScheme] of [[390,844,"light"],[568,320,"dark"],[1440,900,"dark"]]) {
    await listener.setViewportSize({ width, height });
    await listener.emulateMedia({ colorScheme });
    assert.ok(await listener.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const issues = await listener.evaluate(async () => (await window.axe.run()).violations.map(rule => rule.id));
    assert.deepEqual(issues, [], "Public project accessibility");
  }

  await button(owner.getByRole("navigation", { name: "Breadcrumb" }), name).click();
  await share.click();
  await revoke.click();
  await create.waitFor();
  assert.equal((await listener.request.get(manifest)).status(), 404);
  assert.equal((await listener.request.get(audio(updated[1].version_id))).status(), 404);
  await listener.reload();
  await listener.getByText(/link unavailable/i).first().waitFor();
  assert.equal(await listener.locator("audio").count(), 0);
  await create.click();
  await link.waitFor();
  assert.notEqual(await link.getAttribute("href"), href);
  assert.equal((await listener.request.get(manifest)).status(), 404);
  await revoke.click();
  await create.waitFor();
}

async function main() {
  const base = new URL(process.argv[2]);
  assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "Use a disposable local workspace for these sample uploads");
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const owner = await browser.newPage();
    const listener = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    for (const page of [owner, listener]) {
      page.setDefaultTimeout(15000);
      page.on("pageerror", error => errors.push(error.message));
    }
    await owner.goto(base.href);
    await checkProjectLink(owner, listener);
    assert.deepEqual(errors, []);
    console.log("Passed project link creation, signed-out playback, sequence, exact moment handoff, revisions, access removal and link renewal.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkProjectLink };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
