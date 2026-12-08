// Use the QA-only Playwright and axe-core install from the checks workflow.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, firefox, webkit } = require("playwright-core");

const button = (scope, name) => scope.getByRole("button", { name, exact: true });

async function upload(page, audio, revision, title) {
  await button(page, revision ? "Upload revision" : "Add tracks").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: revision ? "Relay-revision.wav" : "Relay.wav",
    mimeType: "audio/wav",
    buffer: audio,
  });
  if (!revision) {
    if (title) await dialog.getByLabel("Track title", { exact: true }).fill(title);
    await dialog.locator("summary").filter({ hasText: "Mix name and tags" }).click();
  }
  // Producers often reuse an export name across multiple bounces.
  await dialog.getByLabel("Mix name", { exact: true }).fill("Rough bounce");
  await button(dialog, revision ? "Save new mix" : "Add to library").click();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  return new URL(page.url()).searchParams.get("mix");
}

async function check(page, origin) {
  await page.goto(new URL("/try", origin).href);
  const originalFile = await page.request.get(new URL("/demo/audio/original", origin).href);
  const revisedFile = await page.request.get(new URL("/demo/audio/revision", origin).href);
  assert.equal(originalFile.status(), 200);
  assert.equal(revisedFile.status(), 200);
  const first = await upload(page, await originalFile.body(), false);
  assert.ok(first);
  const approval = page.getByRole("region", { name: "Mix approval" });
  const draft = page.getByRole("textbox", { name: "Comment", exact: true });

  await draft.fill("Leave the snare alone.");
  await button(page, "Play").click();
  await page.waitForFunction(() => !document.querySelector("audio").paused);
  await button(approval, "Approve this mix").click();
  await button(approval, "Remove approval").waitFor();
  assert.equal(await draft.inputValue(), "Leave the snare alone.");
  assert.ok(await page.locator("audio").evaluate(el => !el.paused));
  await button(page, "Pause").click();
  await draft.fill("");

  const note = "Shorten the kick before the snare.";
  const laterNote = "Lift the bass after the pickup.";
  for (const [time, body] of [[2, note], [4, laterNote]]) {
    await page.getByLabel("Playback position", { exact: true }).fill(String(time));
    await button(page, "Note at 0:0" + time).click();
    await draft.fill(body);
    await button(page, "Post note").click();
    await page.locator(".comment").filter({ hasText: body }).waitFor();
  }

  const toast = page.locator(".toast[role=status]");
  await toast.waitFor();
  assert.ok(await toast.evaluate(status => {
    const { left, top, width, height } = status.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    return hit && !status.contains(hit);
  }), "A save confirmation intercepted the controls underneath it");

  const revisedAudio = await revisedFile.body();
  const second = await upload(page, revisedAudio, true);
  assert.ok(second && second !== first);
  await checkTrackSheet(page, { first, second, note, laterNote, revisedAudio });
  await page.reload();
  await button(approval, "Open approved mix").waitFor();
  assert.match(await approval.innerText(), /Rough bounce · Mix 1/);
  await page.setViewportSize({ width: 320, height: 568 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await draft.fill("Keep this note on the second bounce.");
  page.once("dialog", prompt => prompt.dismiss());
  await button(approval, "Open approved mix").click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  assert.equal(await draft.inputValue(), "Keep this note on the second bounce.");
  await draft.fill("");
  await button(approval, "Open approved mix").click();
  await button(approval, "Remove approval").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);

  await page.getByRole("group", {name:"Mix history"}).getByRole("button",{name:/Latest/}).click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  await button(approval, "Approve this mix instead").click();
  await button(approval, "Remove approval").waitFor();
  await page.reload();
  await button(approval, "Remove approval").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);

  // A one-second print cannot audition an older note at 0:02.
  const {offset}=require("./qa-pcm.cjs").dataChunk(revisedAudio);
  const shortPrint = Buffer.from(revisedAudio.subarray(0, offset + revisedAudio.readUInt32LE(28)));
  shortPrint.writeUInt32LE(shortPrint.length - 8, 4);
  shortPrint.writeUInt32LE(shortPrint.length - offset, offset - 4);
  const third = await upload(page, shortPrint, true);
  assert.notEqual(third, second);
  const history = page.getByRole("group", { name: "Mix history" });
  await history.getByRole("button", { name: /Rough bounce · Mix 1/ }).focus();
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
  assert.match(await history.getByRole("button", { pressed: true }).innerText(), /Mix 1/);
  assert.match(await history.getByRole("button", { name: /Approved/ }).innerText(), /Mix 2/);
  assert.match(await history.getByRole("button", { name: /Latest/ }).innerText(), /Mix 3/);
  await button(approval, "Open approved mix").click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  assert.match(await history.getByRole("button", { pressed: true }).innerText(), /Mix 2/);
  await button(approval, "Remove approval").click();
  await button(approval, "Approve this mix").waitFor();
  await page.reload();
  await button(approval, "Approve this mix").waitFor();
  assert.equal(await button(approval, "Open approved mix").count(), 0);
  await button(page, "Guest library").click();
  const row = page.getByRole("listitem", { name: "Relay", exact: true });
  const oldNote = row.getByRole("button", { name: new RegExp(note) });
  await oldNote.waitFor();
  assert.equal(await row.getByRole("button", { name: /^Hear latest at / }).count(), 0);
  await oldNote.click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
}

async function audioDigest(audio) {
  return audio.evaluate(async element => {
    const response = await fetch(element.currentSrc);
    const hash = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
  });
}

async function checkTrackSheet(page, { first, second, note, laterNote, revisedAudio }) {
  const library = button(page, "Guest library");
  await library.click();
  const sheet = page.getByRole("list", { name: "Producer track sheet" });
  const row = sheet.getByRole("listitem", { name: "Relay", exact: true });
  const feedback = row.getByRole("button", { name: new RegExp(note) });
  await feedback.waitFor();
  assert.match(await feedback.innerText(), /Mix 1 · Earlier recording/);
  assert.match(await row.innerText(), /2 open notes/i);
  assert.match(await row.getByRole("button", { name: /^Open Approved · Mix / }).innerText(), /Mix 1/);

  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  async function checkTransportName() {
    const violations = await row.locator(".sheet-player-toggle").evaluate(async element => {
      const result = await window.axe.run(element, { runOnly: ["label-content-name-mismatch"] });
      return result.violations.map(rule => rule.id);
    });
    assert.deepEqual(violations, [], "The transport's visible label must match its accessible name");
  }
  await checkTransportName();

  // Verify the recording heard, including when both mix display names are identical.
  const play = row.getByRole("button", { name: /^Play /i });
  await play.click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll("audio")).some(el => !el.paused && el.currentTime > 0));
  assert.equal(new URL(page.url()).searchParams.get("track"), null);
  const preview = page.locator("audio").first();
  const revisedDigest = createHash("sha256").update(revisedAudio).digest("hex");
  assert.equal(await audioDigest(preview), revisedDigest);
  await checkTransportName();

  for (const [width, height] of [[390, 844], [844, 390], [320, 568], [1366, 850]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.ok(await preview.evaluate(el => !el.paused));
  }
  const pause = row.getByRole("button", { name: /^Pause /i });
  await pause.focus();
  await page.keyboard.press("Enter");
  await row.getByRole("button", { name: /^Resume at [\d:.]+, latest mix of Relay$/ }).waitFor();
  await button(row, "2 mixes").click();
  await row.getByRole("list", { name: "Mix history for Relay" }).getByRole("button", { name: /Mix 2.*Latest/ }).waitFor();
  for (const [mode, width] of [["dark", 1366], ["light", 390]]) {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme: mode });
    await page.waitForFunction(expected => document.documentElement.dataset.mode === expected, mode);
    const violations = await sheet.evaluate(async element => {
      const result = await window.axe.run(element);
      return result.violations.map(rule => ({ id: rule.id, targets: rule.nodes.map(node => node.target) }));
    });
    assert.deepEqual(violations, [], "Accessibility issues in the " + mode + " track sheet");
  }
  await feedback.click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return audio?.readyState >= 1 && audio.paused && Math.abs(audio.currentTime - 2) < .1;
  });
  await library.click();
  await feedback.and(page.locator(":focus")).waitFor();

  const more = row.locator("summary").filter({ hasText: "1 more note" });
  await more.focus();
  await page.keyboard.press("Enter");
  const later = row.getByRole("button", { name: new RegExp(laterNote) });
  const audition = button(row, "Hear latest at 0:04");
  const libraryUrl = page.url();
  await page.setViewportSize({ width: 320, height: 568 });
  const target = await audition.boundingBox();
  assert.ok(target && target.width >= 44 && target.height >= 44, "Latest-mix audition needs a 44px touch target");
  // Start directly at the cue, then restart it while the same recording is playing.
  for (let attempt = 0; attempt < 2; attempt++) {
    await audition.focus();
    await page.keyboard.press("Enter");
    if (!attempt) {
      await page.waitForFunction(() => {
        const audio = document.querySelector("audio");
        return !audio.paused && audio.readyState >= 2 && audio.currentTime > 0;
      });
      assert.ok(await preview.evaluate(el => el.currentTime >= 3.95), "The revision started before the note's timestamp");
    }
    await page.waitForFunction(() => {
      const audio = document.querySelector("audio");
      return !audio.paused && audio.currentTime >= 4 && audio.currentTime < 4.6;
    }, undefined, { timeout: 2500 });
    assert.equal(await audioDigest(preview), revisedDigest);
    await audition.and(page.locator(":focus")).waitFor();
    assert.equal(page.url(), libraryUrl);
    if (!attempt) await page.waitForFunction(() => document.querySelector("audio").currentTime > 4.7);
  }
  assert.match(await later.innerText(), /Mix 1 · Earlier recording/);
  await later.focus();
  await page.keyboard.press("Enter");
  const comment = page.locator(".comment").filter({ hasText: laterNote });
  const cue = comment.locator(".timestamp");
  await cue.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return audio?.readyState >= 1 && audio.paused && Math.abs(audio.currentTime - 4) < .1;
  });
  await page.setViewportSize({ width: 320, height: 568 });
  for (const control of [cue, button(comment, "Resolve note")]) {
    const bounds = await control.boundingBox();
    assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, "Feedback control needs a 44px touch target");
  }
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goBack();
  await later.and(page.locator(":focus")).waitFor();
  await page.goForward();
  await cue.and(page.locator(":focus")).waitFor();
  // Firefox's automation reload can start a fresh navigation entry. Exercise a browser reload.
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.evaluate(() => window.location.reload()),
  ]);
  await cue.and(page.locator(":focus")).waitFor();
  const returnToSheet = button(page, "Back to track sheet");
  await returnToSheet.waitFor();
  assert.ok((await returnToSheet.boundingBox()).height >= 44);
  const copied = await page.context().newPage();
  try {
    await copied.goto(page.url());
    await copied.locator(".comment").filter({ hasText: laterNote }).locator(".timestamp:focus").waitFor();
    assert.equal(await button(copied, "Back to track sheet").count(), 0);
  } finally {
    await copied.close();
  }
  const draft = page.getByRole("textbox", { name: "Comment", exact: true });
  await draft.fill("Check this against the next print.");
  page.once("dialog", prompt => prompt.dismiss());
  await returnToSheet.click();
  assert.equal(await draft.inputValue(), "Check this against the next print.");
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
  await draft.fill("");
  await returnToSheet.click();
  await later.and(page.locator(":focus")).waitFor();

  // Once the cue is resolved it no longer has a button in the library.
  await page.keyboard.press("Enter");
  await button(comment, "Resolve note").click();
  await comment.waitFor({ state: "hidden" });
  await library.click();
  await button(row, "Open track Relay").and(page.locator(":focus")).waitFor();
  assert.equal(await later.count(), 0);
  await button(row, "Open track Relay").click();
  // The default track action returns to the latest version.
  await page.getByRole("button", { name: "Open approved mix", exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
}

async function main() {
  const origin = new URL(process.argv[2] || "http://127.0.0.1:3250");
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  });
  try {
    const context = await browser.newContext({ viewport: { width: 922, height: 850 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("afterbounce.appearance.v1", JSON.stringify({ mode: "system", palette: "amber" }));
    });
    const errors = [], remoteCalls = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.hostname.endsWith(".supabase.co") || url.pathname.startsWith("/api/")) remoteCalls.push(url.pathname);
    });
    page.setDefaultTimeout(12000);
    await check(page, origin);
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteCalls, []);
    console.log("Passed latest-mix auditions from earlier feedback, short revision handling, original note cues, keyboard focus, responsive playback and mix approval.");
  } finally {
    await browser.close();
  }
}

module.exports = { audioDigest, upload };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
