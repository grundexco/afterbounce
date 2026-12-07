// Exercise the normal producer workflow in an isolated, browser-local guest library.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, webkit, devices } = require("playwright-core");
const { upload } = require("./check-mix-approval.cjs");
const { tone } = require("./check-mix-compare.cjs");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });

async function storedMix(page, track, mix) {
  const versions = await page.evaluate(async trackId => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("afterbounce-guest");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const get = db.transaction("tracks").objectStore("tracks").get(trackId);
        get.onsuccess = () => resolve(get.result.versions);
        get.onerror = () => reject(get.error);
      });
    } finally {
      db.close();
    }
  }, track);
  const version = versions.find(version => version.id === mix);
  assert.ok(version);
  return version;
}

async function assertAudio(page, expected, audio = page.locator("audio")) {
  await page.waitForFunction(element => element.readyState >= 1 && !!element.currentSrc, await audio.elementHandle());
  const actual = await audio.evaluate(async audio => {
    if (!audio.currentSrc.startsWith("blob:")) throw new Error("Expected guest audio");
    const bytes = await (await fetch(audio.currentSrc)).arrayBuffer();
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
  });
  assert.equal(actual, createHash("sha256").update(expected).digest("hex"));
}

async function setSeconds(page, label, value) {
  const field = page.getByLabel("Hook " + label + " seconds");
  await field.fill(String(value));
  await field.press("Enter");
}

async function assertRange(page, start, end) {
  assert.equal(Number(await page.getByLabel("Hook start seconds").inputValue()), start);
  assert.equal(Number(await page.getByLabel("Hook end seconds").inputValue()), end);
}

async function hitCenter(control, label) {
  const target = await control.evaluate(element => {
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, width: box.width, height: box.height, button: element.matches("button"),
      reachable: element.contains(hit), obstruction: hit?.tagName || "outside viewport" };
  });
  assert.ok(target.reachable, `${label} covered by ${target.obstruction} at ${Math.round(target.x)}, ${Math.round(target.y)}`);
  if (target.button) assert.ok(target.width >= 44 && target.height >= 44, `${label} below a 44px touch target`);
  return target;
}

async function assertInvalidTimeVisible(page, field, label) {
  await field.and(page.locator(':focus[aria-invalid="true"]')).waitFor();
  const id = await field.getAttribute("aria-describedby");
  assert.ok(id, label + " must describe how to correct the time");
  const alert = page.getByRole("alert").and(page.locator('[id="' + id + '"]'));
  const viewport = await page.evaluate(() => ({
    top: window.visualViewport.offsetTop,
    bottom: window.visualViewport.offsetTop + window.visualViewport.height,
  }));
  for (const [control, name] of [[field, "field"], [alert, "error"]]) {
    const { y, height } = await hitCenter(control, label + " " + name);
    assert.ok(y - height / 2 >= viewport.top - 1 && y + height / 2 <= viewport.bottom + 1,
      label + " " + name + " extends outside the visible viewport");
  }
}

async function checkHookAudition(page, mobile, original) {
  const initialSize = page.viewportSize();
  const sizes = [
    { width: 320, height: 568 },
    { width: 320, height: 740 },
    { width: 320, height: 390 }, // Approximate the reduced space of an open phone keyboard.
  ];
  if (!mobile) sizes.push(initialSize);
  const adjust = button(page, "Adjust hook");
  const start = page.getByLabel("Hook start seconds");
  const localCompare = button(page, "Compare hook at edited times");
  const headerCompare = button(page, "Compare hook");
  const dialog = page.getByRole("dialog", { name: "Compare hook" });
  const position = dialog.getByRole("slider", { name: "Comparison position" });
  const readsBefore = await originalReadCount(page, original);
  const audio = page.locator(".visualizer-studio > audio");
  const tap = async ({ x, y }) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

  // Reuse the recordings and draft across layouts. Coordinate input detects
  // controls under the sticky header without Playwright scrolling them first.
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const theme of ["light", "dark"]) {
      const layout = `${size.width}×${size.height} ${theme}`;
      const firstPass = size === sizes[0] && theme === "light";
      await page.emulateMedia({ colorScheme: theme });
      await page.locator(`html[data-mode="${theme}"]`).waitFor({ state: "attached" });
      if (firstPass) {
        await page.getByRole("radiogroup", { name: "Preview range" }).getByText("Full mix", { exact: true }).click();
        await button(page, "Play full mix").click();
        await button(page, "Pause full mix").waitFor();
      }
      if (mobile) await adjust.tap();
      else await adjust.press("Enter");
      await start.and(page.locator(":focus")).waitFor();
      // Adjust focuses Start before a queued media pause updates the transport
      // label. Select the settled hook action without scrolling it into view.
      const reached = await page.waitForFunction(() => {
        const local = document.querySelector(".hook-audition");
        const action = local || document.querySelector(".preview-transport > button");
        if (action?.textContent.trim() !== (local ? "Audition hook" : "Play hook")) return false;
        const rect = action.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return action.contains(hit) && (local ? "compact" : "standard");
      }, null, { timeout: 3000 });
      const compact = await reached.jsonValue() === "compact";
      await reached.dispose();
      const play = button(page, compact ? "Audition hook" : "Play hook");
      const pause = button(page, compact ? "Pause audition" : "Pause hook");
      await hitCenter(start, layout + " hook start");
      assert.equal(await headerCompare.isVisible(), true, layout + " lost the header comparison entry");
      if (size.width > 600) assert.equal(await localCompare.isVisible(), false, "Desktop duplicated the comparison action");
      assert.equal(await page.getByRole("radio", { name: "Hook", exact: true }).isChecked(), true);
      assert.ok(await audio.evaluate(el => el.paused), layout + " adjustment started playback");
      await hitCenter(play, layout + " initial playback control");
      if (firstPass) {
        await assertRange(page, 2.5, 4.25);
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.type("8");
        await tap(await hitCenter(play, layout + " invalid hook playback"));
        await assertInvalidTimeVisible(page, start, layout + " invalid start");
        assert.ok(await audio.evaluate(el => el.paused), "An invalid hook started playback");
        await tap(await hitCenter(localCompare, layout + " invalid hook comparison"));
        await start.and(page.locator(':focus[aria-invalid="true"]')).waitFor();
        assert.equal(await dialog.count(), 0, "A local comparison opened with an invalid hook");
      }

      // Moving a paused start earlier must also cue that exact new onset.
      const seconds = theme === "light" ? 2.9 : 2.4;
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(String(seconds));
      await page.keyboard.press("Enter");
      await assertRange(page, seconds, 4.25);
      await page.waitForFunction(cue => {
        const audio = document.querySelector("audio");
        return audio.paused && Math.abs(audio.currentTime - cue) < 0.01;
      }, seconds, { polling: 50 });
      if (size.width <= 600) {
        const localPoint = await hitCenter(localCompare, layout + " comparison beside the edited range");
        const before = await page.evaluate(() => scrollY);
        await tap(localPoint);
        await position.waitFor();
        assert.equal(Number(await position.getAttribute("min")), seconds);
        assert.ok(await dialog.locator("audio").evaluate(el => el.paused));
        assert.equal(await originalReadCount(page, original), readsBefore, "Local entry read the original audio on open");
        await page.keyboard.press("Escape");
        await localCompare.and(page.locator(":focus")).waitFor();
        await hitCenter(localCompare, layout + " comparison return");
        await hitCenter(start, layout + " editing position after comparison");
        assert.ok(Math.abs(await page.evaluate(() => scrollY) - before) <= 44,
          layout + " comparison close moved the editor more than one control height");
        assert.ok(await audio.evaluate(el => el.paused), "Comparison exit resumed the studio");
      }
      await tap(await hitCenter(play, layout + " hook playback"));
      await pause.waitFor();
      await page.waitForFunction(({ seconds, mobile }) => {
        const audio = document.querySelector("audio");
        return !audio.paused && audio.currentTime >= seconds + (mobile ? -0.01 : 0.02) && audio.currentTime <= 4.25;
      }, { seconds, mobile }, { polling: 50 });
      await tap(await hitCenter(pause, layout + " Pause hook"));
      await page.waitForFunction(() => document.querySelector("audio").paused, null, { polling: 50 });
      if (firstPass) {
        // WebKit can deliver an already queued end event after a manual pause.
        const stayedPaused = await audio.evaluate(element => {
          Object.defineProperty(element, "ended", { configurable: true, value: true });
          try {
            element.dispatchEvent(new Event("ended"));
            return element.paused;
          } finally {
            delete element.ended;
          }
        });
        assert.ok(stayedPaused, "A delayed end event restarted a manually paused hook");
      }
    }
  }
  // Close the phone keyboard while comparison is open, then return to the
  // edited end. Rotating to a desktop layout removes the local entry point.
  const end = page.getByLabel("Hook end seconds");
  const fullMix = page.getByRole("radio", { name: "Full mix", exact: true });
  await page.setViewportSize({ width: 320, height: 390 });
  await page.getByRole("radiogroup", { name: "Preview range" }).getByText("Full mix", { exact: true }).click();
  await end.click();
  await end.fill("9");
  await tap(await hitCenter(localCompare, "comparison with invalid end"));
  await assertInvalidTimeVisible(page, end, "320×390 invalid end");
  assert.equal(await dialog.count(), 0);
  const correctionTarget = await hitCenter(localCompare, "comparison beside invalid end");
  await end.fill("4.1");
  // Keep the original touch point through a paint after the error disappears.
  // A sticky title returning here can intercept pointerup on the same gesture.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await localCompare.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)),
    correctionTarget), "Correcting End covered or moved the comparison button");
  await tap(correctionTarget);
  await position.waitFor();
  assert.equal(Number(await position.getAttribute("max")), 4.1);
  assert.ok(await audio.evaluate(el => el.paused), "Comparison started the studio after editing End");
  await page.setViewportSize({ width: 320, height: 568 });
  const back = button(dialog, "Back to editing");
  if (mobile) await back.tap();
  else await back.press("Enter");
  await localCompare.and(page.locator(":focus")).waitFor();
  await hitCenter(localCompare, "comparison return after keyboard dismissal");
  await hitCenter(end, "edited end after keyboard dismissal");
  if (!mobile) {
    await localCompare.press("Enter");
    await dialog.waitFor();
    await page.setViewportSize(initialSize);
    await page.keyboard.press("Escape");
    await start.and(page.locator(":focus")).waitFor();
    await hitCenter(start, "desktop return after resizing from phone");
  }
  await page.setViewportSize(initialSize);
  assert.ok(await fullMix.isChecked(), "Returning from local comparison changed Full mix");
  assert.equal(await button(page, "Audition hook").isVisible(), false);
  await button(page, "Play full mix").click();
  await button(page, "Pause full mix").waitFor();
  const fullMixEntry = mobile ? localCompare : headerCompare;
  if (mobile) await fullMixEntry.tap();
  else await fullMixEntry.press("Enter");
  await position.waitFor();
  assert.equal(Number(await position.getAttribute("max")), 4.1);
  assert.ok(await audio.evaluate(el => el.paused), "Opening comparison left full-mix playback active");
  assert.ok(await dialog.locator("audio").evaluate(el => el.paused));
  await page.keyboard.press("Escape");
  await fullMixEntry.and(page.locator(":focus")).waitFor();
  assert.ok(await fullMix.isChecked(), "Comparison changed the studio's preview range");
}

// The source look and its destination use different WAV bytes. A/B only
// reads the older blob when asked, even in a library with matching mix names.
function observeGuestAuditions() {
  window.guestAudioReads = [];
  window.overlappingAuditions = 0;
  const get = IDBObjectStore.prototype.get;
  IDBObjectStore.prototype.get = function(key) {
    const request = get.call(this, key);
    if (this.name === "audio") {
      window.guestAudioReads.push({ id: key, path: location.pathname });
      if (key === window.holdAudioRead) {
        window.holdAudioRead = null;
        request.addEventListener("success", event => {
          // Delay delivery to the app while keeping the real IDB record and transaction.
          event.stopImmediatePropagation();
          window.releaseAudioRead = () => request.onsuccess(event);
        }, { once: true });
      }
    }
    return request;
  };
  document.addEventListener("playing", () => {
    if ([...document.querySelectorAll("audio")].filter(audio => !audio.paused).length > 1)
      window.overlappingAuditions++;
  }, true);
}

async function originalReadCount(page, original) {
  return page.evaluate(id => window.guestAudioReads.filter(read => read.id === id && read.path === location.pathname).length, original);
}

async function checkComparison(page, mobile, original, originalBytes, revisedBytes, revisedEnd) {
  const open = button(page, "Compare hook");
  const dialog = page.getByRole("dialog", { name: "Compare hook" });
  const revised = dialog.getByRole("button", { name: /Revised/i });
  const source = dialog.getByRole("button", { name: /Original/i });
  const position = dialog.getByRole("slider", { name: "Comparison position" });
  const preview = page.locator(".visualizer-studio > audio");
  const audio = dialog.locator("audio");
  const activate = control => mobile ? control.tap() : control.and(page.locator(":not(:disabled)")).press("Enter");
  assert.equal(await originalReadCount(page, original), 0, "The unopened comparison read the original recording");
  await activate(button(page, "Play hook"));
  await button(page, "Pause hook").waitFor();
  await activate(open);
  await dialog.waitFor();
  const returnTime = await preview.evaluate(el => el.currentTime);
  assert.ok(await preview.evaluate(el => el.paused), "Opening comparison left the editor playing");
  assert.ok(await audio.evaluate(el => el.paused));
  assert.equal(await originalReadCount(page, original), 0, "Opening on Revised loaded the original audio");
  assert.equal(await revised.getAttribute("aria-pressed"), "true");
  assert.match(await revised.innerText(), /Mix 2/);
  assert.match(await source.innerText(), /Mix 1/);
  assert.equal(Number(await position.getAttribute("min")), 1.5);
  assert.equal(Number(await position.getAttribute("max")), revisedEnd);
  assert.match(await dialog.locator("footer").innerText(), /Save destination[\s\S]*Mix 2/);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Hook comparison overflows the viewport");
  for (const control of [source, revised, button(dialog, "Play comparison"), button(dialog, "Back to editing")])
    await hitCenter(control, "Hook comparison control");
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const issues = await dialog.evaluate(async el => (await window.axe.run(el)).violations.map(rule => ({ id: rule.id, targets: rule.nodes.map(node => node.target) })));
  assert.deepEqual(issues, [], "Hook comparison accessibility");

  // Paused swaps retain the chosen cue and must not start a stream.
  await position.fill("2.15");
  const cue = Number(await position.inputValue());
  await activate(source);
  await source.and(page.locator('[aria-pressed="true"]')).waitFor();
  assert.equal(Number(await position.inputValue()), cue);
  assert.ok(await audio.evaluate(el => el.paused));
  assert.ok(await originalReadCount(page, original) > 0);
  await activate(button(dialog, "Play comparison"));
  await assertAudio(page, originalBytes, audio);
  await page.waitForFunction(el => !el.paused && !el.seeking, await audio.elementHandle());
  const originalTime = await audio.evaluate(el => el.currentTime);
  await activate(revised);
  await revised.and(page.locator('[aria-pressed="true"]')).waitFor();
  await assertAudio(page, revisedBytes, audio);
  await page.waitForFunction(el => !el.paused && !el.seeking, await audio.elementHandle());
  assert.ok(Math.abs(await audio.evaluate(el => el.currentTime) - originalTime) < 1, "Changing side lost the hook playhead");
  await activate(source);
  await activate(revised);
  await revised.and(page.locator('[aria-pressed="true"]')).waitFor();
  await assertAudio(page, revisedBytes, audio);
  await activate(button(dialog, "Pause comparison"));
  assert.ok(await audio.evaluate(el => el.paused), "Rapid switching ignored Pause");

  // The original recording continues beyond the edited destination hook.
  // A real Chromium audio clock must stop at that interior boundary and replay from the start.
  await activate(source);
  await source.and(page.locator('[aria-pressed="true"]')).waitFor();
  await position.fill("4.05");
  await activate(button(dialog, "Play comparison"));
  if (!mobile) {
    await button(dialog, "Play comparison").waitFor();
    assert.ok(await audio.evaluate(el => el.paused && Math.abs(el.currentTime - 4.25) < 0.01));
    await activate(button(dialog, "Play comparison"));
    await page.waitForFunction(el => !el.paused && el.currentTime >= 1.5 && el.currentTime < 2.5, await audio.elementHandle());
  }
  const outgoing = await audio.elementHandle();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await open.and(page.locator(":focus")).waitFor();
  assert.ok(await outgoing.evaluate(el => el.paused && !el.hasAttribute("src")), "Closed comparison held an audio stream");
  await outgoing.dispose();
  assert.equal(await page.locator("audio").count(), 1);
  assert.ok(await preview.evaluate((el, time) => el.paused && Math.abs(el.currentTime - time) < 0.02, returnTime));
  assert.equal(await page.getByLabel("Visualizer name").inputValue(), "Folded film, revised");
  await assertRange(page, 1.5, 4.25);
  assert.equal(await page.evaluate(() => window.overlappingAuditions), 0);
}

async function checkDelayedOriginal(page, original, mobile) {
  const open = button(page, "Compare hook");
  const dialog = page.getByRole("dialog", { name: "Compare hook" });
  const source = dialog.getByRole("button", { name: /Original/i });
  const revised = dialog.getByRole("button", { name: /Revised/i });
  const audio = dialog.locator("audio");
  const activate = control => mobile ? control.tap() : control.click();
  // Each reopen creates a fresh comparison. Gate its first read until the exact
  // click cue and any later pause or visibility intent have been checked.
  for (const intent of ["resume", "pause", "hide"]) {
    await activate(open);
    await activate(button(dialog, "Play comparison"));
    await page.waitForFunction(el => !el.paused && !el.seeking && el.readyState >= 2, await audio.elementHandle());
    await source.evaluate((el, id) => {
      window.holdAudioRead = id;
      window.releaseAudioRead = null;
      const audio = el.closest("dialog").querySelector("audio");
      el.addEventListener("click", () => {
        window.clickCue = audio.currentTime;
        window.resumeCues = [];
        audio.addEventListener("playing", () => { if (!audio.paused) window.resumeCues.push(audio.currentTime); });
      }, { capture: true, once: true });
    }, original);
    await activate(source);
    await page.waitForFunction(() => typeof window.releaseAudioRead === "function");
    // WebKit's hidden media clock can settle after pause. Sample the actual
    // pause and the producer-visible cue on both sides of a held storage read.
    const held = await audio.evaluate(async el => {
      const slider = el.closest("dialog").querySelector('input[type="range"]');
      const sample = () => ({ paused: el.paused, cue: Number(slider.value) });
      const first = sample();
      await new Promise(resolve => setTimeout(resolve, 150));
      return { click: window.clickCue, first, last: sample() };
    });
    for (const sample of [held.first, held.last]) {
      assert.ok(sample.paused, "The outgoing revision played during the delayed read");
      assert.ok(Math.abs(sample.cue - held.click) < 0.06, "Displayed cue moved during read: " + JSON.stringify(held));
    }
    if (intent === "pause") await activate(button(dialog, "Pause comparison"));
    if (intent === "hide") await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await page.evaluate(async () => {
      window.releaseAudioRead();
      window.releaseAudioRead = null;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    if (intent === "resume") {
      await source.and(page.locator('[aria-pressed="true"]')).waitFor();
      await page.waitForFunction(() => window.resumeCues.length > 0);
      assert.ok(await page.evaluate(() => Math.abs(window.resumeCues[0] - window.clickCue) < 0.15),
        "The original resumed away from the producer’s switch cue");
    } else {
      await revised.and(page.locator('[aria-pressed="true"]')).waitFor();
      await button(dialog, "Play comparison").waitFor();
      assert.ok(await audio.evaluate(el => el.paused && !window.resumeCues.length),
        intent + " did not cancel the pending audition");
    }
    await activate(button(dialog, "Back to editing"));
    await open.and(page.locator(":focus")).waitFor();
  }
}

async function check(browser, origin, engine, hookControlsOnly) {
  const mobile = engine === "webkit";
  const context = await browser.newContext({
    ...(mobile ? { ...devices["iPhone 13"], viewport: { width: 320, height: 740 } } : { viewport: { width: 1280, height: 840 } }),
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => localStorage.setItem("afterbounce.appearance.v1",
    JSON.stringify({ mode: "system", palette: "fern", motion: "reduce" })));
  context.setDefaultTimeout(mobile ? 30000 : 15000);
  await context.addInitScript(observeGuestAuditions);
  const page = await context.newPage();
  const errors = [], cloudWrites = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if (request.method() !== "GET" && (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")))
      cloudWrites.push(url.pathname);
  });
  const activate = control => mobile ? control.tap() : control.and(page.locator(":not(:disabled)")).press("Enter");
  const transfer = link(page, "Use look on current mix").or(button(page, "Use look on current mix"));
  const back = link(page, "Back to original look");
  async function openDraft() {
    await activate(transfer);
    await back.waitFor();
  }
  const save = button(page, "Save visualizer");
  const field = page.getByLabel("Visualizer name");
  const originalAudio = tone(6, 8000), revisedAudio = tone(4.25, 3000);

  await page.goto(new URL("/try", origin).href);
  await page.getByLabel("Loading library").waitFor({ state: "hidden" });
  const original = await upload(page, originalAudio, false);
  const title = "Night Orchard (East room private playback cut) — Synths, spring reverb, alt bass and strings — Terrace rough session print.";
  await button(page, "Track tools").click();
  await page.getByRole("dialog").getByRole("button", { name: /^Edit track details/ }).click();
  const details = page.getByRole("dialog");
  await details.getByLabel("Track title").fill(title);
  await button(details, "Save details").click();
  await details.waitFor({ state: "hidden" });
  const originalPage = page.url();
  const track = new URL(originalPage).searchParams.get("track");
  await page.getByLabel("Playback position", { exact: true }).fill("2.5");
  await page.getByRole("button", { name: /^Note at / }).click();
  await page.getByLabel("Comment", { exact: true }).fill("Leave the pickup on the first mix.");
  await button(page, "Post note").click();
  await page.locator(".comment").filter({ hasText: "Leave the pickup on the first mix." }).waitFor();

  await link(page, "Make visualizer").click();
  await page.getByRole("button", { name: /Slit scan/ }).click();
  await button(page, "Ice palette").click();
  await button(page, "1:1").click();
  await page.getByLabel("Motion intensity").fill("0.8");
  await setSeconds(page, "end", 5.5);
  await setSeconds(page, "start", 2.5);
  await field.fill("Folded film");
  await save.click();
  await page.waitForURL(url => url.searchParams.has("recipe"));
  const sourceRecipe = new URL(page.url()).searchParams.get("recipe");
  assert.equal(await transfer.count(), 0, "The latest saved look has no later revision");
  const baseline = await storedMix(page, track, original);
  assert.equal(baseline.visualizers[0].id, sourceRecipe);

  await page.goto(originalPage);
  const revision = await upload(page, revisedAudio, true);
  const revisionPage = page.url();
  const tile = page.getByRole("link", { name: /Folded film/ });
  await activate(tile);
  await transfer.waitFor();
  const galleryStudio = page.url();
  await assertAudio(page, originalAudio);
  const target = await transfer.boundingBox();
  assert.ok(target.width >= 44 && target.height >= 44, "The transfer action needs a full touch target");
  await openDraft();
  const draftUrl = new URL(page.url());
  assert.equal(draftUrl.pathname, "/try/visualizer/" + revision);
  assert.equal(draftUrl.searchParams.get("fromRecipe"), sourceRecipe);
  const destination = page.getByRole("heading", { name: "Draft on Rough bounce · Mix 2" });
  await destination.and(page.locator(":focus")).waitFor();
  assert.equal(await page.locator(".studio-heading h1").innerText(), title);
  assert.ok((await button(page, "Adjust hook").boundingBox()).height >= 44);
  await page.getByText(/Hook adjusted from 0:02.50–0:05.50/).waitFor();
  await assertAudio(page, revisedAudio);
  await assertRange(page, 2.5, 4.25);
  assert.equal(await page.getByRole("checkbox", { name: "Animate preview" }).isChecked(), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.locator("audio").evaluate(el => el.paused), "Opening a draft must be silent");
  assert.equal((await storedMix(page, track, revision)).visualizers.length, 0);

  await checkHookAudition(page, mobile, original);
  if (hookControlsOnly) {
    assert.deepEqual(cloudWrites, []);
    assert.deepEqual(errors, []);
    await context.close();
    return;
  }
  await field.fill("Discard this title");
  let warning;
  page.once("dialog", async dialog => { warning = dialog.message(); await dialog.dismiss(); });
  await activate(back);
  assert.match(warning, /without saving/i);
  assert.equal(await field.inputValue(), "Discard this title");
  page.once("dialog", dialog => dialog.accept());
  await activate(back);
  await transfer.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("recipe"), sourceRecipe);
  assert.equal((await storedMix(page, track, revision)).visualizers.length, 0);
  await activate(link(page, "Back to gallery"));
  await tile.and(page.locator(":focus")).waitFor();

  await activate(tile);
  await openDraft();
  await assertRange(page, 2.5, 4.25);
  await setSeconds(page, "start", 1.5);
  await field.fill("Folded film, revised");
  const revisedEnd = (await storedMix(page, track, revision)).duration;
  await checkComparison(page, mobile, original, originalAudio, revisedAudio, revisedEnd);
  await checkDelayedOriginal(page, original, mobile);
  await activate(save);
  await page.waitForURL(url => url.searchParams.has("recipe") && !url.searchParams.has("fromRecipe"));
  const revisedStudio = page.url();
  const copiedRecipe = new URL(revisedStudio).searchParams.get("recipe");
  assert.notEqual(copiedRecipe, sourceRecipe);
  await page.reload();
  await assertAudio(page, revisedAudio);
  await assertRange(page, 1.5, 4.25);
  const revised = await storedMix(page, track, revision);
  assert.equal(revised.visualizers.length, 1);
  const [copy] = revised.visualizers;
  assert.equal(copy.id, copiedRecipe);
  assert.equal(copy.version_id, revision);
  assert.equal(copy.name, "Folded film, revised");
  assert.deepEqual(copy.settings, baseline.visualizers[0].settings);
  assert.deepEqual(revised.comments, []);
  const unchanged = await storedMix(page, track, original);
  assert.deepEqual(unchanged.visualizers, baseline.visualizers);
  assert.deepEqual(unchanged.comments, baseline.comments);
  assert.equal(await transfer.count(), 0);
  await activate(link(page, "Back to gallery"));
  const originalTile = page.locator(".saved-visualizer").filter({ has: page.getByText("Folded film", { exact: true }) });
  await originalTile.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), original);

  // A source hook entirely outside a sub-half-second destination uses the whole new mix.
  await page.goto(revisionPage);
  const tinyAudio = tone(0.375, 2000);
  const shortVersion = await upload(page, tinyAudio, true);
  await page.goto(galleryStudio);
  await openDraft();
  await assertRange(page, 0, 0.375);
  await assertAudio(page, tinyAudio);
  const compare = button(page, "Compare hook");
  const comparison = page.getByRole("dialog", { name: "Compare hook" });
  const position = comparison.getByRole("slider", { name: "Comparison position" });
  const originalSide = comparison.getByRole("button", { name: /Original/i });
  await activate(compare);
  const tinyEnd = (await storedMix(page, track, shortVersion)).duration;
  assert.equal(Number(await position.getAttribute("max")), tinyEnd);
  assert.match(await comparison.innerText(), /0:00\.375/);
  await position.press("End");
  assert.ok(Math.abs(Number(await position.inputValue()) - tinyEnd) < 1e-6);
  await position.press("Home");
  assert.equal(Number(await position.inputValue()), 0);
  await activate(button(comparison, "Back to editing"));
  await compare.and(page.locator(":focus")).waitFor();
  await activate(button(page, "Adjust hook"));
  await page.getByLabel("Hook start seconds").and(page.locator(":focus")).waitFor();
  await assertRange(page, 0, 0.375);
  assert.ok(await page.locator("audio").evaluate(el => el.paused));
  await activate(button(page, "Play hook"));
  await button(page, "Pause hook").waitFor();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return !audio.paused && audio.currentTime >= 0 && audio.currentTime <= 0.375;
  });
  if (!mobile) {
    // The active loop must still wrap naturally at the short mix's endpoint.
    await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.2, null, { polling: 25 });
    await page.waitForFunction(() => {
      const audio = document.querySelector("audio");
      return !audio.paused && audio.currentTime < 0.1;
    }, null, { polling: 25 });
  }
  await activate(button(page, "Pause hook"));
  assert.equal((await storedMix(page, track, shortVersion)).visualizers.length, 0);
  const stranger = await browser.newPage();
  await stranger.goto(page.url());
  await stranger.getByRole("heading", { name: "Unable to open visualizer" }).waitFor();
  assert.equal(await stranger.locator("audio").count(), 0);
  assert.equal(await button(stranger, "Save visualizer").count(), 0);
  await stranger.close();
  let cleanPrompt = false;
  page.once("dialog", async dialog => { cleanPrompt = true; await dialog.accept(); });
  await activate(back);
  await transfer.and(page.locator(":focus")).waitFor();
  assert.equal(cleanPrompt, false, "Auditioning an unchanged short hook must leave the draft clean");
  // A later, longer recording can have a partial overlap or none at all.
  await page.goto(revisionPage);
  await upload(page, tone(7, 4300), true);
  await page.goto(revisedStudio);
  await openDraft();
  await setSeconds(page, "end", 6);
  const start = page.getByLabel("Hook start seconds");
  await start.fill("invalid");
  await activate(compare);
  await start.and(page.locator(':focus[aria-invalid="true"]')).waitFor();
  assert.equal(await comparison.count(), 0, "An invalid edit opened a comparison with stale timing");
  await setSeconds(page, "start", 3.9);
  await activate(compare);
  await activate(originalSide);
  await originalSide.and(page.locator('[aria-pressed="true"]')).waitFor();
  assert.equal(Number(await position.getAttribute("min")), 3.9);
  assert.equal(Number(await position.getAttribute("max")), revisedEnd);
  await activate(button(comparison, "Back to editing"));
  await setSeconds(page, "start", 4.5);
  await activate(compare);
  assert.ok(await originalSide.isDisabled(), "Off-recording hook offered an unplayable original");
  assert.equal(Number(await position.getAttribute("min")), 4.5);
  assert.equal(Number(await position.getAttribute("max")), 6);
  await activate(button(comparison, "Back to editing"));
  await assertRange(page, 4.5, 6);
  assert.deepEqual(cloudWrites, []);
  assert.deepEqual(errors, []);
  await context.close();
}

async function main() {
  const [origin = "http://127.0.0.1:3259", engine = "chromium"] = process.argv.slice(2);
  const hookControlsOnly = process.argv.includes("--hook-controls");
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ args: ["--disable-audio-output"] });
  try {
    await check(browser, origin, engine, hookControlsOnly);
    console.log(engine + " passed responsive hook audition and comparison, keyboard dismissal, focus return and guest isolation.");
    if (!hookControlsOnly) console.log(engine + " passed bounded A/B source switching, saved look transfer, guarded cancellation, source audio identity and short revisions.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
