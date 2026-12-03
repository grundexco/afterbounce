// Resolve from a producer library using generated recordings in an isolated guest context.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, webkit, devices } = require("playwright-core");
const { audioDigest, upload } = require("./check-mix-approval.cjs");
const { tone } = require("./check-mix-compare.cjs");
const { addNote, guestRecord } = require("./check-guest-copy.cjs");

const title = "Relay";
const earlyNote = { author: "Mara Vale", time: 3.2, stamp: "0:03.20", body: "Move the kick forward." };
const neighborNote = { author: "Ren Grey", time: 3.2, stamp: "0:03.20", body: earlyNote.body };
const laterNote = { author: "Lee Park", time: 3.8, stamp: "0:03.80", body: "Listen to the release." };
const revisedNote = { author: "Emil West", time: 60, stamp: "1:00", body: "Listen to this revision." };
const button = (scope, name) => scope.getByRole("button", { name });
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

async function failNextTrackWrite(page, id) {
  await page.evaluate(trackId => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (record, ...args) {
      if (this.name === "tracks" && record.id === trackId) {
        IDBObjectStore.prototype.put = put;
        throw new DOMException("Synthetic quota failure", "QuotaExceededError");
      }
      return put.call(this, record, ...args);
    };
  }, id);
}

async function assertStoredNotes(page, original, resolved) {
  const current = await guestRecord(page, original.id);
  assert.equal(current.current_version_id, original.current_version_id);
  assert.deepEqual(current.versions.map(m => [m.id, m.comments]), original.versions.map(m => [
    m.id, m.comments.map(note => ({ ...note, resolved: resolved.includes(note.id) })),
  ]), "Only the selected source note's resolved flag should change");
}

async function assertDescription(action, note) {
  const description = await action.evaluate(el => (el.getAttribute("aria-describedby") || "").split(/\s+/)
    .map(id => document.getElementById(id)?.textContent.trim()).join(" "));
  assert.ok(description.includes(note.author) && description.includes(note.body),
    "Accessible action description must distinguish the author and note");
}

async function visibleFocus(page, action) {
  await action.and(page.locator(":focus")).waitFor();
  await page.waitForFunction(() => {
    const active = document.activeElement;
    const rect = active.getBoundingClientRect();
    return active !== document.body && active.contains(document.elementFromPoint(
      rect.x + rect.width / 2, rect.y + rect.height / 2));
  });
}

async function check(browser, origin, mobile) {
  const layout = mobile ? "list" : "sheet";
  const theme = mobile ? "dark" : "light";
  const context = await browser.newContext({
    ...(mobile ? { ...devices["iPhone 13"], viewport: { width: 320, height: 640 } } : { viewport: { width: 1280, height: 820 } }),
    reducedMotion: "reduce",
  });
  try {
    await context.addInitScript(mode => {
      localStorage.setItem("afterbounce.appearance.v1", JSON.stringify({ mode, motion: "reduce" }));
      document.addEventListener("loadedmetadata", event => {
        if (event.target instanceof HTMLAudioElement) event.target.muted = true;
      }, true);
    }, theme);
    const page = await context.newPage();
    const errors = [], cloudWrites = [];
    const activate = action => mobile ? action.tap() : action.press("Enter");
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", req => {
      const url = new URL(req.url());
      if (req.method() !== "GET" && (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")))
        cloudWrites.push(url.pathname);
    });

    await page.goto(new URL("/try", origin).href);
    // The Add tracks button is in the server HTML before client-side IndexedDB opens.
    await page.getByText("0 tracks · 0 mixes", { exact: true }).waitFor();
    const sourceBytes = tone(12, 4000);
    const source = await upload(page, sourceBytes, false);
    for (const note of [earlyNote, neighborNote, laterNote])
      await addNote(page, note.time, note.body, note.author);
    const latestBytes = tone(64, 7000);
    const latest = await upload(page, latestBytes, true);
    await addNote(page, revisedNote.time, revisedNote.body, revisedNote.author);
    const trackId = new URL(page.url()).searchParams.get("track");
    const original = await guestRecord(page, trackId);
    assert.deepEqual(original.versions.map(m => m.id), [latest, source]);
    assert.notEqual(source, latest);
    const byAuthor = Object.fromEntries(original.versions.flatMap(m => m.comments.map(n => [n.author, n.id])));
    assert.equal(new Set(Object.values(byAuthor)).size, 4);

    await page.goto(new URL("/try?view=review", origin).href);
    const queue = page.getByRole("list", { name: "Open notes" });
    const search = page.getByRole("textbox", { name: "Search open notes" });
    await search.fill(laterNote.stamp);
    await queue.locator("#review-row-" + byAuthor[laterNote.author]).waitFor();
    assert.equal(await queue.getByRole("button").count(), 1, "An exact fractional cue should find only that note");
    assert.equal(await queue.locator(".review-cue").textContent(), "Open note at " + laterNote.stamp);
    await search.fill("");

    await page.goto(new URL("/try", origin).href);
    const row = page.getByRole("listitem", { name: title, exact: true });
    const toggle = row.locator(".sheet-history-toggle");
    const layoutRadio = page.getByRole("radio", { name: "Track " + layout, exact: true });
    await layoutRadio.check();
    if (mobile) await activate(toggle);
    const feedback = row.locator(".sheet-feedback");
    const undo = button(feedback, /^Undo/);
    const group = note => feedback.locator(".sheet-note-group").filter({ hasText: note.body }).filter({ hasText: note.author });
    const openNote = note => button(group(note), new RegExp("^Open note at " + note.stamp.replace(".", "\\.") + "(?:\\s|$)"));
    const resolve = note => button(group(note), /^Resolve note/);
    const count = n => feedback.getByText(n ? n + (n === 1 ? " open note" : " open notes") : "No open notes", { exact: true });
    async function show(note) {
      if (!await group(note).isVisible()) await activate(feedback.locator(".sheet-more-notes > summary"));
      await group(note).waitFor();
    }
    await count(4).waitFor();
    assert.equal(await page.locator("html").getAttribute("data-mode"), theme);
    await show(earlyNote);
    await group(neighborNote).getByText("By " + neighborNote.author, { exact: true }).waitFor();
    await group(earlyNote).getByText("By " + earlyNote.author, { exact: true }).waitFor();
    await assertDescription(resolve(earlyNote), earlyNote);
    await assertDescription(resolve(neighborNote), neighborNote);
    assert.equal(await resolve(earlyNote).getAttribute("id"), "sheet-resolve-" + byAuthor[earlyNote.author]);
    // Read each cue before auditioning. The two identical notes still have separate actions.
    async function assertCue(note, mix) {
      const noteRow = group(note);
      assert.equal(await openNote(note).count(), 1, "Note should be discoverable by its spoken cue");
      assert.equal((await noteRow.locator(".sheet-note-cue").textContent()).trim(), "Open note at " + note.stamp);
      assert.equal(await resolve(note).getAttribute("aria-label"), "Resolve note at " + note.stamp + " on Mix " + mix);
      if (mix === 1) assert.equal(await noteRow.locator(".sheet-audition").innerText(), "Hear latest at " + note.stamp);
    }
    for (const note of [earlyNote, neighborNote, laterNote]) await assertCue(note, 1);
    await assertCue(revisedNote, 2);
    if (mobile) {
      const audition = await group(earlyNote).getByRole("button", { name: "Hear latest at " + earlyNote.stamp }).boundingBox();
      const resolveAction = await resolve(earlyNote).boundingBox();
      assert.ok(audition.height >= 44 && resolveAction.height >= 44, "Compact note actions need full touch targets");
      assert.ok(Math.abs(audition.y - resolveAction.y) < 1, "Compact fractional note actions should fit side by side");
    }

    const audio = page.locator("audio");
    for (const note of [laterNote, earlyNote]) {
      await audio.evaluate(el => {
        window.auditionSeek = null;
        el.addEventListener("seeking", () => { window.auditionSeek = el.currentTime; }, { once: true });
      });
      await activate(group(note).getByRole("button", { name: "Hear latest at " + note.stamp, exact: true }));
      await page.waitForFunction(() => {
        const el = document.querySelector("audio");
        return window.auditionSeek !== null && !el.paused && !el.seeking;
      });
      const heard = await page.evaluate(() => window.auditionSeek);
      assert.ok(Math.abs(heard - note.time) < 0.15, `Requested ${note.stamp}, heard ${heard}s`);
    }
    const playback = await audio.evaluate(el => {
      window.auditionUnderTest = el;
      window.resolveMediaEvents = [];
      for (const type of ["pause", "emptied"])
        el.addEventListener(type, () => window.resolveMediaEvents.push(type));
      return { time: el.currentTime, src: el.currentSrc };
    });
    assert.equal(await audioDigest(audio), hash(latestBytes));

    // A failed update keeps its original note actionable. A failed Undo must retain the same receipt.
    await failNextTrackWrite(page, trackId);
    await activate(resolve(earlyNote));
    await feedback.getByRole("alert").waitFor();
    await visibleFocus(page, resolve(earlyNote));
    await count(4).waitFor();
    await assertStoredNotes(page, original, []);
    await activate(resolve(earlyNote));
    await visibleFocus(page, undo);
    await count(3).waitFor();
    const receipt = feedback.locator(".sheet-resolution");
    await assertDescription(undo, earlyNote);
    await receipt.getByText(earlyNote.body, { exact: true }).waitFor();
    const receiptText = await receipt.getByRole("status").innerText();
    assert.ok(receiptText.includes(earlyNote.author) && receiptText.includes("Mix 1 at " + earlyNote.stamp),
      "Undo receipt must identify the correct author of otherwise identical notes");
    assert.equal(await undo.getAttribute("aria-label"), "Undo resolution of note at " + earlyNote.stamp + " on Mix 1");
    await assertCue(laterNote, 1);
    await assertStoredNotes(page, original, [byAuthor[earlyNote.author]]);
    await failNextTrackWrite(page, trackId);
    await activate(undo);
    await feedback.getByRole("alert").waitFor();
    await visibleFocus(page, undo);
    await assertStoredNotes(page, original, [byAuthor[earlyNote.author]]);
    await activate(undo);
    await visibleFocus(page, resolve(earlyNote));
    await count(4).waitFor();
    await assertStoredNotes(page, original, []);
    const continued = await audio.evaluate(el => ({ playing: !el.paused, same: el === window.auditionUnderTest,
      src: el.currentSrc, time: el.currentTime }));
    assert.ok(continued.same && continued.playing && continued.src === playback.src && continued.time >= playback.time - 0.03,
      "Resolve and Undo interrupted the latest recording or rewound the cue");
    assert.deepEqual(await page.evaluate(() => window.resolveMediaEvents), [],
      "Resolution should not stop or reload the audition, even briefly");

    await activate(button(row, /^Pause latest mix/));
    await row.getByRole("slider", { name: "Seek latest mix of " + title }).fill("6.7");
    for (const [index, note] of [neighborNote, revisedNote, laterNote, earlyNote].entries()) {
      await show(note);
      await activate(resolve(note));
      await visibleFocus(page, undo);
      await count(3 - index).waitFor();
    }
    await assertStoredNotes(page, original, Object.values(byAuthor));
    await activate(undo);
    await visibleFocus(page, resolve(earlyNote));
    await count(1).waitFor();
    await assertStoredNotes(page, original, [byAuthor[neighborNote.author], byAuthor[revisedNote.author], byAuthor[laterNote.author]]);
    assert.ok(await audio.evaluate(el => el === window.auditionUnderTest && el.paused && Math.abs(el.currentTime - 6.7) < .03));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.reload();
    await layoutRadio.waitFor();
    if (mobile) await activate(toggle);
    await count(1).waitFor();
    await group(earlyNote).waitFor();
    assert.equal(await group(neighborNote).count(), 0);
    assert.equal(await group(revisedNote).count(), 0);
    await assertCue(earlyNote, 1);
    await activate(openNote(earlyNote));
    await page.locator(".comment").filter({ hasText: earlyNote.body }).filter({ hasText: earlyNote.author })
      .getByRole("button", { name: "Play note at " + earlyNote.stamp, exact: true }).and(page.locator(":focus")).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("mix"), source);
    await page.waitForFunction(cue => {
      const el = document.querySelector("audio");
      return el.readyState >= 1 && el.paused && Math.abs(el.currentTime - cue) < 0.01;
    }, earlyNote.time);
    assert.equal(await audioDigest(audio), hash(sourceBytes));
    assert.deepEqual(cloudWrites, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function main() {
  const [origin = "http://127.0.0.1:3259", engine = "chromium"] = process.argv.slice(2);
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ args: ["--disable-audio-output"] });
  try {
    if (engine !== "webkit") await check(browser, origin, false);
    await check(browser, origin, true);
    console.log(engine + " passed fractional library cues, original and latest audio, Resolve, Undo, failed-write retry and persisted guest feedback.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
