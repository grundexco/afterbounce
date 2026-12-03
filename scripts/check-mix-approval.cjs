// Use the QA-only Playwright and axe-core install from the checks workflow.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, firefox, webkit } = require("playwright-core");

const origin = new URL(process.argv[2] || "http://127.0.0.1:3250");
const engine = process.argv[3] || "chromium";
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

async function upload(page, audio, revision) {
  await button(page, revision ? "Upload revision" : "Add tracks").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: revision ? "Relay-revision.wav" : "Relay.wav",
    mimeType: "audio/wav",
    buffer: audio,
  });
  if (!revision) {
    await dialog.locator("summary").filter({ hasText: "Mix name and tags" }).click();
  }
  // Producers often reuse an export name across multiple bounces.
  await dialog.getByLabel("Mix name", { exact: true }).fill("Rough bounce");
  await button(dialog, revision ? "Save new mix" : "Add to library").click();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  return new URL(page.url()).searchParams.get("mix");
}

async function check(page) {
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
  await page.getByLabel("Playback position", { exact: true }).fill("2");
  await button(page, "Note at 0:02").click();
  await draft.fill(note);
  await button(page, "Post note").click();
  await page.locator(".comment").filter({ hasText: note }).waitFor();

  const revisedAudio = await revisedFile.body();
  const second = await upload(page, revisedAudio, true);
  assert.ok(second && second !== first);
  await checkTrackSheet(page, { first, second, note, revisedAudio });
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

  await page.locator(".version-strip").getByRole("button").first().click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  await button(approval, "Approve this mix instead").click();
  await button(approval, "Remove approval").waitFor();
  await page.reload();
  await button(approval, "Remove approval").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);

  const third = await upload(page, await revisedFile.body(), true);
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
}

async function checkTrackSheet(page, { first, second, note, revisedAudio }) {
  const library = button(page, "Guest library");
  await library.click();
  const sheet = page.getByRole("list", { name: "Producer track sheet" });
  const row = sheet.getByRole("listitem", { name: "Relay", exact: true });
  const feedback = row.getByRole("button", { name: new RegExp(note) });
  await feedback.waitFor();
  assert.match(await feedback.innerText(), /Mix 1 · Earlier recording/);
  assert.match(await row.innerText(), /1 open note/i);
  assert.match(await row.getByRole("button", { name: /^Open Approved · Mix / }).innerText(), /Mix 1/);

  // Verify the recording heard, including when both mix display names are identical.
  const play = row.getByRole("button", { name: /^Play /i });
  await play.click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll("audio")).some(el => !el.paused && el.currentTime > 0));
  assert.equal(new URL(page.url()).searchParams.get("track"), null);
  const preview = page.locator("audio").first();
  const digest = await preview.evaluate(async element => {
    const response = await fetch(element.currentSrc);
    const hash = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
  });
  assert.equal(digest, createHash("sha256").update(revisedAudio).digest("hex"));

  for (const [width, height] of [[390, 844], [844, 390], [320, 568], [1366, 850]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.ok(await preview.evaluate(el => !el.paused));
  }
  const pause = row.getByRole("button", { name: /^Pause /i });
  await pause.focus();
  await page.keyboard.press("Enter");
  await play.waitFor();
  await button(row, "2 mixes").click();
  await row.getByRole("list", { name: "Mix history for Relay" }).getByRole("button", { name: /Mix 2.*Latest/ }).waitFor();
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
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
  await button(row, "Open track Relay").click();
  // The default track action returns to the latest version.
  await page.getByRole("button", { name: "Open approved mix", exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
}

async function main() {
  const browser = await ({ chromium, firefox, webkit }[engine]).launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 922, height: 850 } });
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
    await check(page);
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteCalls, []);
    console.log("Passed library preview audio identity, responsive playback, original feedback cues, exact-mix approval and draft protection.");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
