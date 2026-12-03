// Exercise the same selected-note comparison in a guest or disposable owner's workspace.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, firefox, webkit, devices } = require("playwright-core");
const { audioDigest, upload } = require("./check-mix-approval.cjs");

const button = (root, name) => root.getByRole("button", { name, exact: true });
const selectedNote = page => page.getByRole("region", { name: "Selected note", exact: true });
const shortcut = page => selectedNote(page).getByRole("button", { name: /^Compare this note with latest/i });
const dialog = page => page.getByRole("dialog");
const side = (page, letter) => dialog(page).getByRole("button", { name: new RegExp("^Listen to " + letter + "\\b") });
const position = page => dialog(page).getByRole("slider", { name: "Comparison position" });
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

async function activate(control, touch) {
  if (touch) await control.tap();
  else await control.press("Enter");
}

async function checkSelectedNoteComparison(page, { source, latest, note, sourceHash, latestHash, action = shortcut(page), touch = false }) {
  const review = page.locator("audio").first();
  const reviewUrl = page.url();
  const input = page.getByRole("textbox", { name: "Comment", exact: true });
  await selectedNote(page).getByText(note.body, { exact: true }).waitFor();
  const target = await action.boundingBox();
  assert.ok(target.width >= 44 && target.height >= 44, "Note comparison needs a full touch target");
  assert.notEqual(source.id, latest.id);
  assert.notEqual(sourceHash, latestHash);
  assert.equal(new URL(reviewUrl).searchParams.get("mix"), source.id);
  if (await review.evaluate(el => el.readyState === 0 && el.paused))
    await activate(button(page, "Play"), touch);
  await page.waitForFunction(() => {
    const media = document.querySelector("audio");
    return media?.currentSrc && media.readyState >= 1;
  });
  assert.equal(await audioDigest(review), sourceHash);
  await input.fill("Double-check the room before sending this.");
  // Capture the actual native time at the trigger, independently of React's last update.
  await action.evaluate(el => {
    el.addEventListener("click", () => { window.reviewAtCompare = document.querySelector("audio").currentTime; }, { once: true });
  });
  await page.getByLabel("Playback position", { exact: true }).fill(String(note.time + 1));
  if (await review.evaluate(el => el.paused)) await activate(button(page, "Play"), touch);
  const chromiumClock = page.context().browser().browserType().name() === "chromium";
  // Headless WebKit can deliver playing before its emulated device clock advances.
  await page.waitForFunction(threshold => {
    const el = document.querySelector("audio");
    return el.readyState >= 2 && !el.paused && el.currentTime >= threshold;
  }, note.time + (chromiumClock ? 1.2 : .9), { timeout: 9500 }).catch(async cause => {
    const state = await review.evaluate(el => ({ time: el.currentTime, paused: el.paused, seeking: el.seeking, ready: el.readyState, end: el.duration }));
    throw new Error("The review audio did not reach the comparison entry: " + JSON.stringify(state), { cause });
  });

  await activate(action, touch);
  await side(page, "A").and(page.locator('[aria-pressed="true"]:enabled')).waitFor();
  const entry = await page.evaluate(() => window.reviewAtCompare);
  assert.ok(entry > note.time + .8, "Fixture must open after the selected note");
  assert.equal(await review.evaluate(el => el.paused), true);
  assert.equal(Number(await position(page).inputValue()), note.time);
  assert.equal(await dialog(page).locator("audio").evaluate(el => el.paused), true);
  const comparisonNote = dialog(page).getByRole("group", { name: "Comparison note" });
  await comparisonNote.getByText(note.body, { exact: true }).waitFor();
  if (note.author) assert.ok((await comparisonNote.innerText()).includes(note.author));
  assert.match(await side(page, "B").innerText(), /Latest/);
  assert.equal(await dialog(page).getByRole("combobox", { name: "Comparison mix B" }).count(), 0);
  const audition = dialog(page).locator("audio");

  for (const [letter, expected] of [["A", sourceHash], ["B", latestHash]]) {
    if (letter === "B") await activate(side(page, "B"), touch);
    assert.equal(Number(await position(page).inputValue()), note.time, "Switching the paused source moved the note cue");
    await audition.evaluate(el => {
      window.firstComparisonPlay = null;
      el.addEventListener("playing", () => { window.firstComparisonPlay = el.currentTime; }, { once: true });
    });
    await activate(button(dialog(page), "Play comparison"), touch);
    await page.waitForFunction(cue => {
      const el = document.querySelector("dialog[open] audio");
      return el?.readyState >= 2 && !el.paused && !el.seeking && Number.isFinite(window.firstComparisonPlay) && el.currentTime >= cue - .01;
    }, note.time);
    const firstPlay = await page.evaluate(() => window.firstComparisonPlay);
    assert.ok(Math.abs(firstPlay - note.time) < .12, letter + " began at " + firstPlay + " instead of " + note.time);
    assert.equal(await audioDigest(audition), expected, letter + " used the wrong recording");
    assert.equal(await page.locator("audio").evaluateAll(els => els.filter(el => !el.paused).length), 1);
    await activate(button(dialog(page), "Pause comparison"), touch);
    await position(page).fill(String(note.time));
  }
  if (touch) await button(dialog(page), "Close dialog").tap();
  else await page.keyboard.press("Escape");
  await action.and(page.locator(":focus")).waitFor();
  assert.equal(page.url(), reviewUrl);
  assert.equal(await input.inputValue(), "Double-check the room before sending this.");
  assert.ok(await review.evaluate((el, time) => el.paused && Math.abs(el.currentTime - time) < .04, entry),
    "Closing must restore the original review clock, paused");
  assert.equal(await audioDigest(review), sourceHash);
  await selectedNote(page).getByText(note.body, { exact: true }).waitFor();
  await input.fill("");
  return { note: note.time, reviewEntry: entry };
}

async function checkGuest(browser, origin, touch) {
  const { tone } = require("./check-mix-compare.cjs");
  const { addNote } = require("./check-guest-copy.cjs");
  const context = await browser.newContext(touch
    ? { ...devices["iPhone 13"], viewport: { width: 320, height: 568 }, reducedMotion: "reduce" }
    : { viewport: { width: 1280, height: 800 } });
  try {
    await context.addInitScript(() => {
      // Keep synthetic tones inaudible and allow muted preview on mobile WebKit.
      document.addEventListener("loadstart", event => {
        if (event.target instanceof HTMLAudioElement) event.target.muted = true;
      }, true);
    });
    const page = await context.newPage();
    const errors = [], backend = [];
    page.on("pageerror", error => errors.push(error.message));
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")) backend.push(url.pathname);
    });
    await page.goto(new URL("/try", origin).href);
    const sourceBytes = tone(14, 3100), latestBytes = tone(9, 8100);
    const source = { id: await upload(page, sourceBytes, false) };
    const note = { body: "Keep the room tail.", time: 3.8, author: "Tess" };
    const first = await addNote(page, note.time, note.body, "Tess");
    const id = (await first.locator("button.timestamp").getAttribute("id")).slice("note-cue-".length);
    await addNote(page, 3.8, "Check the gate at the same cue.", "Luca");
    await addNote(page, 9, "Listen to the cut.", "Kai");
    await addNote(page, 14, "Final sample of the rough.", "Mara");
    const latest = { id: await upload(page, latestBytes, true) };
    const latestNote = await addNote(page, 1, "Master check.");
    await latestNote.locator("button.timestamp").click();
    await selectedNote(page).getByText("Master check.", { exact: true }).waitFor();
    assert.equal(await shortcut(page).count(), 0, "The latest mix cannot compare a note with itself");
    await button(page, "Guest library").click();
    const row = page.getByRole("listitem", { name: "Relay", exact: true });
    const rowNote = page.locator("#sheet-note-" + id);
    await row.waitFor();
    if (!await rowNote.isVisible()) await activate(row.locator(".sheet-more-notes > summary"), touch);
    await activate(rowNote, touch);
    await page.locator("#note-cue-" + id).and(page.locator(":focus")).waitFor();
    const conversation = page.locator(".comment").filter({ has: page.locator("#note-cue-" + id) });
    const rowAction = conversation.getByRole("button", { name: /^Compare this note with latest/i });
    if (touch) {
      // Check the user's landing position before any Playwright click can scroll the button into view.
      const reachable = await rowAction.evaluate(async el => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
      assert.ok(reachable, "Compare must be within reach on arrival from a library note");
    }
    const result = await checkSelectedNoteComparison(page, {
      source, latest, note, sourceHash: hash(sourceBytes), latestHash: hash(latestBytes),
      touch, action: touch ? rowAction : shortcut(page),
    });

    for (const [time, text] of [[9, "Listen to the cut."], [14, "Final sample of the rough."]]) {
      const comment = page.locator(".comment").filter({ hasText: text });
      await activate(comment.locator("button.timestamp"), touch);
      await selectedNote(page).getByText(text, { exact: true }).waitFor();
      await activate(shortcut(page), touch);
      const a = side(page, "A"), b = side(page, "B");
      await a.and(page.locator('[aria-pressed="true"]:enabled')).waitFor({ timeout: 9000 }).catch(async cause => {
        throw new Error("Opening the " + time + "s note failed: " + await dialog(page).allTextContents(), { cause });
      });
      assert.equal(Number(await position(page).inputValue()), time);
      await activate(b, touch);
      assert.equal(Number(await position(page).inputValue()), 9);
      assert.equal(await button(dialog(page), "Play comparison").isDisabled(), true);
      assert.equal(await dialog(page).locator("audio").evaluate(el => el.paused), true);
      await dialog(page).getByText(/seek earlier to listen/i).waitFor();
      if (time === 14) await dialog(page).getByText(/before this note/i).waitFor();
      await activate(a, touch);
      assert.equal(Number(await position(page).inputValue()), time, "Switching back lost the original cue");
      if (time === 14) assert.equal(await button(dialog(page), "Play comparison").isDisabled(), true);
      await activate(b, touch);
      await position(page).fill("2.7");
      assert.equal(await button(dialog(page), "Play comparison").isEnabled(), true);
      await activate(a, touch);
      assert.equal(Number(await position(page).inputValue()), 2.7, "A deliberate seek on B must win");
      await activate(button(dialog(page), "Close dialog"), touch);
      await shortcut(page).and(page.locator(":focus")).waitFor();
    }
    await activate(page.getByRole("button", { name: /^Back to track (sheet|list)$/ }), touch);
    await rowNote.and(page.locator(":focus")).waitFor();
    assert.deepEqual(backend, []);
    assert.deepEqual(errors, []);
    console.log(touch ? "320px touch" : "Desktop keyboard", result);
  } finally { await context.close(); }
}

async function main() {
  const [origin = "http://127.0.0.1:3259", engine = "chromium"] = process.argv.slice(2);
  const browser = await ({ chromium, webkit, firefox }[engine]).launch(engine === "chromium" ? { args: ["--disable-audio-output"] } : {});
  try {
    if (engine !== "webkit") await checkGuest(browser, origin, false);
    if (engine !== "firefox") await checkGuest(browser, origin, true);
  } finally { await browser.close(); }
}

module.exports = { checkSelectedNoteComparison };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
