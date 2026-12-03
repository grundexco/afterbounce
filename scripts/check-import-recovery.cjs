const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, devices, firefox, webkit } = require("playwright-core");
const { createSampleProject } = require("./check-project-order.cjs");

const button = (scope, name) => scope.getByRole("button", { name, exact: true });

async function dropFiles(page, surface, files) {
  const transfer = await page.evaluateHandle(entries => {
    const data = new DataTransfer();
    for (const { name, type, encoded } of entries) {
      const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      data.items.add(new File([bytes], name, { type }));
    }
    return data;
  }, files.map(file => ({ name: file.name, type: file.mimeType, encoded: file.buffer.toString("base64") })));
  try {
    await surface.dispatchEvent("drop", { dataTransfer: transfer });
  } finally {
    await transfer.dispose();
  }
}

async function verifyTracks(page, expected) {
  const names = page.locator(".sheet-title-block strong");
  for (const title of expected) await button(page, "Open track " + title).waitFor();
  // An additional copy from the same batch must be caught even if it has the same title.
  assert.deepEqual((await names.allTextContents()).sort(), [...expected].sort());
}

async function verifyRecordings(page, recordings) {
  const audio = page.locator("audio");
  for (const [title, bytes] of recordings) {
    await button(page, "Play latest mix of " + title).click();
    await page.waitForFunction(() => {
      const el = document.querySelector("audio");
      return el && !el.paused && el.currentTime > 0;
    });
    const hash = await audio.evaluate(async el => {
      const response = await fetch(el.currentSrc);
      if (!response.ok) throw Error("Could not read the playing recording.");
      const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
      return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    });
    assert.equal(hash, createHash("sha256").update(bytes).digest("hex"), title + " plays the wrong file");
    await button(page, "Pause latest mix of " + title).click();
  }
}

// Run in an empty guest, local or disposable signed-in producer library.
async function checkImportRecovery(page) {
  const { demoWav } = await import("../lib/demo-audio.js");
  const first = demoWav(false), second = demoWav(true);
  const file = (name, buffer, mimeType = "audio/wav") => ({ name, buffer, mimeType });
  const broken = "Broken export.wav";
  const notes = "Notes.txt";
  const batch = [file("Low Tide.wav", first), file(broken, Buffer.from("Unreadable WAV")),
    file("High Tide.wav", second), file(notes, Buffer.from("Track notes"), "text/plain")];
  const library = page.url();
  await createSampleProject(page, "Import recovery", []);
  const project = page.url();
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const dialog = page.getByRole("dialog");
  const picker = dialog.locator('input[type="file"]');
  if (touch) {
    await button(page, "Add tracks").tap();
    await picker.setInputFiles(batch);
  } else {
    await dropFiles(page, page.locator(".import-surface"), batch);
  }
  const list = dialog.getByRole("list", { name: "Selected audio" });
  const row = filename => list.getByRole("listitem").filter({ hasText: filename });
  const select = filename => row(filename).locator("button[aria-pressed]");
  await row(broken).getByText("Scan failed", { exact: true }).waitFor();
  await row(notes).getByText("Unsupported file", { exact: true }).waitFor();
  await select("Low Tide.wav").click();
  await dialog.getByLabel("Track title", { exact: true }).fill("Low Tide edit");
  // The selected invalid file must not stop validation of the two ready files.
  await select(broken).click();
  const saveReady = button(dialog, "Add 2 ready tracks");
  await saveReady.waitFor();
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  for (const [width, height, theme] of [[320, 568, "light"], [568, 320, "dark"], [768, 900, "light"], [1440, 900, "dark"]]) {
    await page.emulateMedia({ colorScheme: theme });
    await page.waitForFunction(expected => document.documentElement.dataset.modePreference !== "system"
      || document.documentElement.dataset.mode === expected, theme);
    await page.setViewportSize({ width, height });
    await dialog.evaluate(el => Promise.allSettled(el.getAnimations({subtree:true}).filter(animation =>
      animation.effect.getTiming().iterations !== Infinity).map(animation => animation.finished)));
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    const issues = await dialog.evaluate(async el => (await window.axe.run(el)).violations.map(issue => ({ rule: issue.id, nodes: issue.nodes.map(node => node.target) })));
    assert.equal(issues.length, 0, "Import recovery accessibility at " + width + "px: " + JSON.stringify(issues));
  }

  // Use the recovery action with the invalid row selected, as a keyboard user would.
  await saveReady.focus();
  await page.keyboard.press("Enter");
  const done = button(dialog, "Done");
  await done.waitFor();
  await select(broken).and(page.locator(":focus")).waitFor();
  for (const filename of ["Low Tide.wav", "High Tide.wav"])
    await row(filename).getByRole("status").filter({ hasText: "Saved" }).waitFor();
  await dialog.getByRole("status").filter({ hasText: /2 tracks added to Import recovery\. 2 files need attention/i }).waitFor();
  const independent = await page.context().newPage();
  try {
    await independent.goto(project);
    await verifyTracks(independent, ["High Tide", "Low Tide edit"]);
  } finally {
    await independent.close();
  }

  // A retry of the corrupt export may fail again. Both earlier saves must survive.
  await button(dialog, "Retry scan").click();
  await row(broken).getByText("Scan failed", { exact: true }).waitFor();
  assert.equal(await dialog.getByRole("button", { name: /Add .*ready track/ }).count(), 0);
  await button(row(broken), "Remove " + broken).click();
  const corrected = Buffer.from(first);
  // Scale the synthetic 16-bit WAV to make the replacement distinguishable from each original.
  for (let i = 44; i < corrected.length; i += 2) corrected.writeInt16LE(Math.round(corrected.readInt16LE(i) / 2), i);
  await picker.setInputFiles(file("Recovered cut.wav", corrected));
  await button(dialog, "Add 1 ready track").click();
  await select(notes).and(page.locator(":focus")).waitFor();
  await dialog.getByRole("status").filter({ hasText: /3 tracks added to Import recovery\. 1 file needs attention/i }).waitFor();
  await done.click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(page.url(), project, "A batch import must return to its project");
  await button(page, "Open track Low Tide edit").and(page.locator(":focus")).waitFor();
  const recordings = new Map([["Low Tide edit", first], ["High Tide", second], ["Recovered cut", corrected]]);
  await page.reload();
  await verifyTracks(page, [...recordings.keys()]);
  await verifyRecordings(page, recordings);
  await page.goto(library);
  await verifyTracks(page, [...recordings.keys()]);
}

async function main() {
  const origin = process.argv[2] || "http://127.0.0.1:3250";
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const context = await browser.newContext(engine === "webkit"
      ? { ...devices["iPhone 13"], colorScheme: "light" }
      : { viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    await context.addInitScript(() => {
      if (location.protocol.startsWith("http"))
        localStorage.setItem("afterbounce.appearance.v1", JSON.stringify({ mode: "system" }));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    context.on("weberror", event => errors.push(event.error().message));
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")) errors.push("Unexpected guest backend request");
    });
    await page.goto(new URL("/try", origin).href);
    await checkImportRecovery(page);
    assert.deepEqual(errors, []);
    console.log("Passed mixed-file import, partial saves, recovery, original audio and project membership after reload.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkImportRecovery };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
