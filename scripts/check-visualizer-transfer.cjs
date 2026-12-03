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

async function assertAudio(page, expected) {
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  const actual = await page.locator("audio").evaluate(async audio => {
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

async function checkHookAudition(page, mobile) {
  const initialSize = page.viewportSize();
  const sizes = [
    { width: 320, height: 568 },
    { width: 320, height: 740 },
    { width: 320, height: 390 }, // Approximate the reduced space of an open phone keyboard.
  ];
  if (!mobile) sizes.push(initialSize);
  const adjust = button(page, "Adjust hook");
  const start = page.getByLabel("Hook start seconds");
  const audio = page.locator("audio");
  const tap = async ({ x, y }) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

  // Reuse the recordings and draft across layouts. Coordinate input detects
  // controls under the sticky header without Playwright scrolling them first.
  for (const size of sizes) {
    await page.setViewportSize(size);
    const compact = size.height === 390;
    const play = button(page, compact ? "Audition hook" : "Play hook");
    const pause = button(page, compact ? "Pause audition" : "Pause hook");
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
      await hitCenter(start, layout + " hook start");
      assert.equal(await page.getByRole("radio", { name: "Hook", exact: true }).isChecked(), true);
      assert.ok(await audio.evaluate(el => el.paused), layout + " adjustment started playback");
      await hitCenter(play, layout + " initial playback control");
      if (firstPass) {
        await assertRange(page, 2.5, 4.25);
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.type("8");
        await tap(await hitCenter(play, layout + " invalid hook playback"));
        await start.and(page.locator(':focus[aria-invalid="true"]')).waitFor();
        assert.ok(await audio.evaluate(el => el.paused), "An invalid hook started playback");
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
  await page.setViewportSize(initialSize);
}

async function check(browser, origin, engine) {
  const mobile = engine === "webkit";
  const context = await browser.newContext({
    ...(mobile ? { ...devices["iPhone 13"], viewport: { width: 320, height: 740 } } : { viewport: { width: 1280, height: 840 } }),
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => localStorage.setItem("afterbounce.appearance.v1",
    JSON.stringify({ mode: "system", palette: "fern", motion: "reduce" })));
  context.setDefaultTimeout(mobile ? 30000 : 15000);
  const page = await context.newPage();
  const errors = [], cloudWrites = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if (request.method() !== "GET" && (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")))
      cloudWrites.push(url.pathname);
  });
  const activate = control => mobile ? control.tap() : control.press("Enter");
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
  await button(page, "Edit track details").click();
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

  await checkHookAudition(page, mobile);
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
  await activate(save);
  await page.waitForURL(url => url.searchParams.has("recipe") && !url.searchParams.has("fromRecipe"));
  const copiedRecipe = new URL(page.url()).searchParams.get("recipe");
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
  assert.deepEqual(cloudWrites, []);
  assert.deepEqual(errors, []);
  await context.close();
}

async function main() {
  const [origin = "http://127.0.0.1:3259", engine = "chromium"] = process.argv.slice(2);
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ args: ["--disable-audio-output"] });
  try {
    await check(browser, origin, engine);
    console.log(engine + " passed hook audition across themes and viewport sizes, saved look transfer, guarded cancellation, source audio identity, short revisions and guest isolation.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
