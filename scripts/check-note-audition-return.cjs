// Verify actual recorded bytes and media time across library → source note → library.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, firefox, webkit, devices } = require("playwright-core");
const { addNote } = require("./check-guest-copy.cjs");
const { upload, audioDigest } = require("./check-mix-approval.cjs");
const { tone } = require("./check-mix-compare.cjs");

const hash = bytes => createHash("sha256").update(bytes).digest("hex");

function observeMedia() {
  window.noteReturnPlayCount = 0;
  window.guestAudioReads = 0;
  const get = IDBObjectStore.prototype.get;
  IDBObjectStore.prototype.get = function(key) {
    if (this.name === "audio") window.guestAudioReads++;
    const request = get.call(this, key);
    if (this.name === "tracks" && key === window.deferTrack) {
      window.deferTrack = null;
      request.addEventListener("success", event => {
        event.stopImmediatePropagation();
        window.finishTrackRead = () => request.onsuccess(event);
      }, { once: true });
    }
    return request;
  };
  document.addEventListener("play", () => window.noteReturnPlayCount++, true);
  document.addEventListener("playing", e => {
    if (e.target instanceof HTMLAudioElement) window.firstPlayingTime ??= e.target.currentTime;
  }, true);
  document.addEventListener("loadedmetadata", e => { if (e.target instanceof HTMLAudioElement) e.target.muted = true; }, true);
  document.addEventListener("click", e => {
    if (e.target.closest?.("button.sheet-note")) {
      const audio = document.querySelector("audio");
      window.libraryDeparture = { time: audio.currentTime, plays: window.noteReturnPlayCount };
      window.departedPlayer = audio;
    }
  }, true);
}

async function check(browser, origin, mobile) {
  const context = await browser.newContext(mobile
    ? { ...devices["iPhone 13"], viewport: { width: 320, height: 640 }, reducedMotion: "reduce" }
    : { viewport: { width: 1280, height: 820 }, reducedMotion: "reduce" });
  try {
    await context.addInitScript(observeMedia);
    const page = await context.newPage();
    const errors = [], writes = [];
    context.on("page", tab => tab.on("pageerror", e => errors.push(e.message)));
    page.on("pageerror", e => errors.push(e.message));
    context.on("request", req => {
      const url = new URL(req.url());
      if (req.method() !== "GET" && (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co"))) writes.push(url.pathname);
    });
    await page.goto(new URL("/try", origin).href);
    await page.getByText("0 tracks · 0 mixes", { exact: true }).waitFor();
    const sourceBytes = tone(12, 4500), revisedBytes = tone(60, 7200);
    const original = await upload(page, sourceBytes, false);
    await addNote(page, 1.5, "First note.");
    const target = await addNote(page, 3.8, "Check the room tail.");
    const noteId = (await target.locator("button.timestamp").getAttribute("id")).slice("note-cue-".length);
    const revision = await upload(page, revisedBytes, true);
    const layout = mobile ? "list" : "sheet";
    const radio = page.getByRole("radio", { name: "Track " + layout, exact: true });
    const row = page.getByRole("listitem", { name: "Relay", exact: true });
    const note = row.locator("#sheet-note-" + noteId);
    const audio = page.locator("audio");
    const search = page.getByRole("textbox", { name: "Search library", exact: true });
    const activate = control => mobile ? control.tap() : control.press("Enter");
    const listing = new URL("/try", origin).href;
    async function showTarget() {
      await radio.check();
      await search.fill("Relay");
      if (mobile && await row.locator(".sheet-history-toggle").getAttribute("aria-expanded") !== "true")
        await activate(row.locator(".sheet-history-toggle"));
      if (!await note.isVisible()) await activate(row.locator(".sheet-more-notes > summary"));
      await note.waitFor();
    }
    await page.goto(listing);
    await showTarget();

    async function openNote() {
      await activate(note);
      await page.locator("#note-cue-" + noteId).and(page.locator(":focus")).waitFor();
      assert.equal(new URL(page.url()).searchParams.get("mix"), original);
      await page.waitForFunction(() => {
        const media = document.querySelector("audio");
        return media?.readyState >= 1 && media.paused && Math.abs(media.currentTime - 3.8) < .02;
      });
      assert.equal(await audioDigest(audio), hash(sourceBytes));
      assert.ok(await page.evaluate(() => !window.departedPlayer.isConnected && window.departedPlayer.paused));
      return page.evaluate(() => window.libraryDeparture);
    }

    async function returnToLibrary(native) {
      if (native) await page.goBack();
      else await activate(page.getByRole("button", { name: "Back to track " + layout, exact: true }));
      await note.and(page.locator(":focus")).waitFor();
      await page.waitForFunction(() => {
        const target = document.activeElement, box = target.getBoundingClientRect();
        return target.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
      assert.ok(await radio.isChecked());
      assert.equal(await search.inputValue(), "Relay");
      assert.equal(await audio.count(), 1);
    }

    async function finishHeldRead() {
      await page.waitForFunction(() => typeof window.finishTrackRead === "function");
      await page.evaluate(async () => {
        window.finishTrackRead();
        window.finishTrackRead = null;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
    }

    async function idle(readsBefore) {
      await row.locator('.sheet-player[data-phase="idle"]').waitFor();
      await row.getByRole("button", { name: "Play latest mix of Relay", exact: true }).waitFor();
      assert.equal(await row.getByRole("button", { name: /^Resume / }).count(), 0);
      assert.ok(await audio.evaluate(el => el.paused && !el.currentSrc && !el.getAttribute("src")), "An idle library loaded a recording");
      assert.equal(await page.evaluate(() => window.guestAudioReads), readsBefore, "An idle return fetched guest audio bytes");
    }

    // Known seek positions should appear exactly; for playing departures, the
    // native paused time is the reference, independent of the test's click time.
    async function checkResume(trackRow, title, exactCue) {
      const control = trackRow.getByRole("button", { name: /^Resume at / });
      await control.waitFor();
      const cue = (await control.innerText()).trim().replace(/\s+/g, " ")
        .match(/^Resume at\s*(\d+:\d{2}(?:\.\d{2})?)$/i)?.[1];
      assert.ok(cue, "Show the precise cue inside the resume action");
      if (exactCue != null) assert.equal(cue, exactCue);
      await trackRow.getByRole("button", { name: "Resume at " + cue + ", latest mix of " + title, exact: true }).waitFor();
      const [minutes, seconds] = cue.split(":").map(Number);
      const mediaTime = await audio.evaluate(el => el.currentTime);
      assert.ok(Math.abs(minutes * 60 + seconds - mediaTime) <= .011,
        "Visible resume cue " + cue + " does not match the parked audio at " + mediaTime);
      const box = await control.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44, "Resume needs a full touch target");
      return control;
    }

    await openNote();
    const idleReads = await page.evaluate(() => window.guestAudioReads);
    await returnToLibrary(false);
    await idle(idleReads);

    const seek = row.getByRole("slider", { name: "Seek latest mix of Relay", exact: true });
    for (const playing of [false, true]) {
      await seek.fill(playing ? "12.5" : "7.1");
      await page.waitForFunction(time => Math.abs(document.querySelector("audio").currentTime - time) < .02, playing ? 12.5 : 7.1);
      const parked = await checkResume(row, "Relay", playing ? "0:12.50" : "0:07.10");
      if (playing) await activate(parked);
      await page.waitForFunction(({ position, playing }) => {
        const media = document.querySelector("audio");
        const expectedState = playing ? media?.readyState >= 2 && !media.paused && !media.seeking : media?.paused;
        return media?.currentSrc && expectedState && Math.abs(media.currentTime - position) < 2;
      }, { position: playing ? 12.5 : 7.1, playing });
      assert.equal(await audioDigest(audio), hash(revisedBytes));
      const departure = await openNote();
      assert.equal(await page.evaluate(() => window.noteReturnPlayCount), departure.plays, "Opening a note started source playback");
      if (!mobile && !playing) {
        await activate(page.getByRole("button", { name: "Play", exact: true }));
        // The paused flag changes before the queued play event reaches the counter.
        // Include this requested playback in the baseline for the library return.
        await page.waitForFunction(before => !document.querySelector("audio").paused && window.noteReturnPlayCount === before + 1, departure.plays);
      }
      const playsBeforeReturn = await audio.evaluate(el => {
        window.sourceNotePlayer = el;
        return window.noteReturnPlayCount;
      });
      await returnToLibrary(mobile ? !playing : playing);
      await page.waitForFunction(time => {
        const media = document.querySelector("audio");
        // A mobile browser can defer metadata for paused audio. Its native cue
        // and current source must already be set before the user presses Play.
        return media?.currentSrc && media.paused && Math.abs(media.currentTime - time) < .08;
      }, departure.time, { timeout: 4500 }).catch(async error => {
        const returned = await audio.evaluate(el => ({ time: el.currentTime, src: !!el.currentSrc, paused: el.paused }));
        throw new Error("Library audition failed to restore " + departure.time + "s: " + JSON.stringify(returned), { cause: error });
      });
      assert.equal(await audioDigest(audio), hash(revisedBytes), "Return loaded a different recording");
      assert.equal(await page.evaluate(() => window.noteReturnPlayCount), playsBeforeReturn, "Library return started playback");
      assert.ok(await page.evaluate(() => window.sourceNotePlayer.paused), "The previous note player kept playing");
      assert.ok(Math.abs(Number(await seek.inputValue()) - departure.time) < .08, "The row's seek control lost its cue");
      await page.evaluate(() => { window.firstPlayingTime = null; });
      await activate(await checkResume(row, "Relay", playing ? undefined : "0:07.10"));
      await page.waitForFunction(() => {
        const el = document.querySelector("audio");
        return el?.readyState >= 2 && !el.paused && Number.isFinite(window.firstPlayingTime);
      });
      // Headless WebKit can report playing without an advancing device clock.
      if (browser.browserType().name() === "chromium") await page.waitForFunction(time =>
        document.querySelector("audio").currentTime > time + .02, departure.time);
      const playingTime = await page.evaluate(() => window.firstPlayingTime);
      assert.ok(Number.isFinite(playingTime) && Math.abs(playingTime - departure.time) < .5,
        "Resumed playback started at " + playingTime + " instead of " + departure.time);
      await activate(row.getByRole("button", { name: "Pause latest mix of Relay", exact: true }));
    }

    // A real paused start is distinguishable from an idle row with a duration.
    await seek.fill("0");
    await page.waitForFunction(() => document.querySelector("audio").currentTime === 0);
    await checkResume(row, "Relay", "0:00");
    await openNote();
    await returnToLibrary(true);
    await checkResume(row, "Relay", "0:00");
    await page.waitForFunction(() => Boolean(document.querySelector("audio")?.currentSrc));
    assert.equal(await audioDigest(audio), hash(revisedBytes));

    if (!mobile && browser.browserType().name() === "chromium") {
      await seek.fill("59.8");
      await page.waitForFunction(() => Math.abs(document.querySelector("audio").currentTime - 59.8) < .02);
      await activate(await checkResume(row, "Relay", "0:59.80"));
      await row.locator('.sheet-player[data-phase="ended"]').waitFor();
      await row.getByRole("button", { name: "Play latest mix of Relay", exact: true }).waitFor();
      assert.ok(await audio.evaluate(el => el.ended), "The recording must reach its natural end");
      await openNote();
      const reads = await page.evaluate(() => window.guestAudioReads);
      await returnToLibrary(false);
      await idle(reads);
    }

    if (!mobile) {
      // The same player can be auditioning a different still-visible track while
      // the producer opens a note. Restore the sound and row focus independently.
      const guideBytes = tone(18, 5400);
      await upload(page, guideBytes, false, "Relay guide");
      const guideId = new URL(page.url()).searchParams.get("track");
      await page.goto(listing);
      await showTarget();
      const guide = page.getByRole("listitem", { name: "Relay guide", exact: true });
      await guide.getByRole("slider").fill("5.4");
      await page.waitForFunction(() => Math.abs(document.querySelector("audio").currentTime - 5.4) < .02);
      await openNote();
      await returnToLibrary(true);
      await guide.locator('.sheet-player[data-phase="paused"]').waitFor();
      await row.locator('.sheet-player[data-phase="idle"]').waitFor();
      await page.waitForFunction(() => Math.abs(document.querySelector("audio").currentTime - 5.4) < .02);
      assert.equal(await audioDigest(audio), hash(guideBytes));
      await checkResume(guide, "Relay guide", "0:05.40");
      assert.equal(await row.getByRole("button", { name: /^Resume / }).count(), 0);

      // If the match check is slow, an audition manually selected on return wins.
      await openNote();
      await page.evaluate(id => { window.deferTrack = id; }, guideId);
      await returnToLibrary(false);
      await page.waitForFunction(() => typeof window.finishTrackRead === "function");
      await seek.fill("8.2");
      await page.waitForFunction(() => Math.abs(document.querySelector("audio").currentTime - 8.2) < .02);
      await finishHeldRead();
      assert.ok(await audio.evaluate(el => el.paused && Math.abs(el.currentTime - 8.2) < .02));
      assert.equal(await audioDigest(audio), hash(revisedBytes));

      await openNote();
      const reads = await page.evaluate(() => window.guestAudioReads);
      const views = page.getByRole("navigation", { name: "Library views" });
      await views.getByRole("button", { name: /^Needs review/ }).click();
      await page.getByRole("list", { name: "Open notes" }).waitFor();
      await views.getByRole("button", { name: /^All tracks/ }).click();
      await idle(reads);
      await showTarget();
    }

    await seek.fill("7.3");
    await page.waitForFunction(() => Math.abs(document.querySelector("audio").currentTime - 7.3) < .02);
    // A pasted source URL in another tab has no originating audition. Posting
    // a revision there must also retire the parked audio in the original tab.
    await openNote();
    const trackId = new URL(page.url()).searchParams.get("track");
    if (!mobile) await page.evaluate(() => {
      // Hold just this tab's refreshed library listing until after Back. Per-track
      // reads still go to the real database, including the other tab's revision.
      const getAll = IDBObjectStore.prototype.getAll;
      const pending = [];
      IDBObjectStore.prototype.getAll = function(...args) {
        const request = getAll.apply(this, args);
        if (this.name === "tracks") request.addEventListener("success", event => {
          event.stopImmediatePropagation();
          pending.push(() => request.onsuccess(event));
        }, { once: true });
        return request;
      };
      window.releaseLibraryUpdates = () => {
        IDBObjectStore.prototype.getAll = getAll;
        for (const release of pending) release();
      };
    });
    const other = await context.newPage();
    await other.goto(page.url());
    await other.locator("#note-cue-" + noteId).waitFor();
    assert.equal(await other.getByRole("button", { name: /^Back to track (sheet|list)$/ }).count(), 0);
    await other.getByRole("button", { name: "Guest library", exact: true }).click();
    await other.getByRole("listitem", { name: "Relay", exact: true }).waitFor();
    assert.ok(await other.locator("audio").evaluate(el => el.paused && !el.currentSrc && !el.getAttribute("src")));
    await other.goto(page.url());
    await other.locator("#note-cue-" + noteId).waitFor();
    const third = await upload(other, tone(20, 9800), true);
    assert.notEqual(third, revision);
    if (mobile) await page.waitForFunction(() => document.querySelectorAll('[aria-label="Mix history"] button').length === 3);
    else {
      assert.equal(await page.getByRole("group",{name:"Mix history"}).getByRole("button").count(), 2, "Fixture should still show the superseded library snapshot");
      await page.evaluate(id => { window.deferTrack = id; }, trackId);
    }
    const changedReads = await page.evaluate(() => window.guestAudioReads);
    await returnToLibrary(true);
    if (!mobile) await finishHeldRead();
    await idle(changedReads);
    if (!mobile) await page.evaluate(() => window.releaseLibraryUpdates());
    await other.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
  } finally { await context.close(); }
}

async function main() {
  const [origin = "http://127.0.0.1:3259", engine = "chromium"] = process.argv.slice(2);
  const type = { chromium, firefox, webkit }[engine];
  assert.ok(type, "Choose chromium, firefox, or webkit");
  const browser = await type.launch(engine === "chromium" ? { args: ["--disable-audio-output"] } : {});
  try {
    if (engine !== "webkit") await check(browser, origin, false);
    if (engine !== "firefox") await check(browser, origin, true);
    console.log(engine + " passed paused audition return, original note focus, native Back, recording identity and stale-mix isolation.");
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
