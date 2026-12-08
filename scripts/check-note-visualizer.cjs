const {tool,look}=require("./studio-tools.cjs");
// Exercises the guest workspace using two browser contexts and generated PCM audio.
const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { chromium, webkit, devices } = require("playwright-core");
const { upload } = require("./check-mix-approval.cjs");
const { tone } = require("./check-mix-compare.cjs");

const button = (root, name) => root.getByRole("button", { name, exact: true });
const link = (root, name) => root.getByRole("link", { name, exact: true });

async function addNote(page, time, body) {
  await page.getByLabel("Playback position", { exact: true }).fill(String(time));
  await page.getByRole("button", { name: /^Note at / }).click();
  await page.getByLabel("Comment", { exact: true }).fill(body);
  await button(page, "Post note").click();
  await page.locator(".comment").filter({ hasText: body }).waitFor();
}

async function assertRange(page, start, end) {
  await tool(page,"Clip");
  const field = page.getByLabel("Hook start seconds");
  await field.waitFor();
  assert.equal(Number(await field.inputValue()), start);
  assert.equal(Number(await page.getByLabel("Hook end seconds").inputValue()), end);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function assertPausedAt(page, seconds) {
  await page.waitForFunction(cue => {
    const audio = document.querySelector("audio");
    return audio?.readyState >= 1 && audio.paused && Math.abs(audio.currentTime - cue) < 0.01;
  }, seconds);
}

async function assertFocusedInView(page, target) {
  await target.and(page.locator(":focus")).waitFor();
  await page.waitForFunction(() => {
    const active = document.activeElement;
    const rect = active.getBoundingClientRect();
    return active !== document.body && active.contains(
      document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    );
  });
}

async function samplePoster(row) {
  await row.scrollIntoViewIfNeeded();
  const canvas = row.locator("canvas");
  await canvas.waitFor();
  return canvas.evaluate(async element => {
    // Sample the composition at display scale so a few different grain pixels
    // alone cannot make two otherwise identical looks pass.
    const sample = document.createElement("canvas");
    sample.width = sample.height = 12;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    for (let attempt = 0; attempt < 120; attempt++) {
      ctx.drawImage(element, 0, 0, 12, 12);
      const rgba = ctx.getImageData(0, 0, 12, 12).data;
      if (new Set(new Uint32Array(rgba.buffer)).size > 16)
        return Array.from(rgba).filter((_, i) => i % 4 !== 3);
      await new Promise(requestAnimationFrame);
    }
    throw new Error("Expected nonblank saved artwork");
  });
}

async function check(browser, origin, engine) {
  const context = await browser.newContext({
    ...(engine === "webkit" ? devices["iPhone 13"] : { viewport: { width: 1280, height: 840 } }),
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  const cloudWrites = [];
  const activate = control => engine === "webkit" ? control.tap() : control.press("Enter");
  page.on("pageerror", err => errors.push(err.message));
  page.on("request", req => {
    const url = new URL(req.url());
    if (req.method() !== "GET" && (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")))
      cloudWrites.push(url.pathname);
  });
  await page.goto(new URL("/try", origin).href);
  const projectName = "Night drive — original mixes and late-session revisions";
  await button(page, "+ New project").click();
  const projectForm = page.getByRole("dialog");
  await projectForm.getByLabel("Project name").fill(projectName);
  await button(projectForm, "Create project").click();
  await page.getByRole("heading", { name: projectName, exact: true }).waitFor();
  const projectId = new URL(page.url()).searchParams.get("project");
  assert.ok(projectId);
  const audio = tone(6, 8000);
  const source = await upload(page, audio, false);
  const sourcePage = page.url();
  await addNote(page, 3.2, "Start the hook on this attack.");
  await addNote(page, 6, "Use the tail of this take.");
  const revision = await upload(page, tone(4, 3000), true);
  const revisionPage = page.url();
  assert.notEqual(revision, source);
  const history = page.getByRole("group", { name: "Mix history" });
  await history.getByRole("button", { name: /Rough bounce · Mix 1/ }).click();
  const rail = page.getByRole("region", { name: "Timeline comments" });
  const marker = rail.getByRole("button", { name: /note at 0:03\.20/ });
  const timestamp = button(page, "Play note at 0:03.20");
  const selected = page.getByRole("region", { name: "Selected note" });
  for (const trigger of [marker, timestamp]) {
    await activate(trigger);
    await activate(button(selected, "Close selected note"));
    await selected.waitFor({ state: "hidden" });
    await trigger.and(page.locator(":focus")).waitFor();
  }
  await activate(marker);
  // Wait for the normal playhead-driven action to advance beyond the immutable note.
  await page.waitForFunction(() => {
    const make = Array.from(document.links).find(a => a.textContent.trim() === "Make visualizer");
    return make && Number(new URL(make.href).searchParams.get("start")) > 3.35 &&
      !document.querySelector("audio").paused;
  });
  const fromNote = link(page, "Make visualizer from note");
  const noteUrl = new URL(await fromNote.getAttribute("href"), origin);
  assert.equal(noteUrl.pathname, "/try/visualizer/" + source);
  assert.ok(noteUrl.searchParams.get("note"));
  const target = await fromNote.boundingBox();
  assert.ok(target?.height >= 44 && target.width >= 44, "The note action should have a full touch target");
  await activate(fromNote);
  await assertRange(page, 3.2, 6);
  const backToNote = link(page, "Back to note");
  const noteReturn = new URL(await backToNote.getAttribute("href"), origin);
  const returnTarget = await backToNote.boundingBox();
  assert.ok(returnTarget?.height >= 44 && returnTarget.width >= 44, "The studio return needs a full touch target");
  assert.equal(noteReturn.searchParams.get("track"), new URL(sourcePage).searchParams.get("track"));
  assert.equal(noteReturn.searchParams.get("project"), projectId);
  assert.equal(noteReturn.searchParams.get("mix"), source);
  assert.equal(noteReturn.searchParams.get("returnNote"), noteUrl.searchParams.get("note"));
  await look(page,"Halation");
  await tool(page,"Export");await page.getByLabel("Visualizer name").fill("Attack exposure");
  let warning;
  page.once("dialog", async dialog => {
    warning = dialog.message();
    await dialog.dismiss();
  });
  await activate(backToNote);
  assert.match(warning, /without saving/);
  assert.equal(await page.getByLabel("Visualizer name").inputValue(), "Attack exposure");
  await button(page, "Save visualizer").click();
  await page.waitForURL(url => url.searchParams.has("recipe"));
  const recipe = new URL(page.url()).searchParams.get("recipe");
  assert.ok(!new URL(page.url()).searchParams.has("note"));
  const looks = [
    ["Halation", "Attack exposure"],
    ["Ink bloom", "Attack ink"],
    ["Phase print", "Attack phase"],
  ];
  // Only the look changes. All three use the same hook, palette and source.
  for (const [style, name] of looks.slice(1)) {
    const previous = page.url();
    await look(page,style);
    await tool(page,"Export");await page.getByLabel("Visualizer name").fill(name);
    await button(page, "Save as a new visualizer").click();
    await page.waitForURL(url => url.href !== previous && url.searchParams.has("recipe"));
  }

  // Feedback can be resolved in another tab while its visualizer is open.
  const library = await context.newPage();
  await library.goto(sourcePage);
  const comment = library.locator(".comment").filter({ hasText: "Start the hook on this attack." });
  await button(comment, "Resolve note").click();
  await comment.waitFor({ state: "hidden" });
  await library.close();
  // A note takes precedence if both navigation cues reach the studio.
  const bothCues = new URL(page.url());
  bothCues.searchParams.set("returnRecipe", bothCues.searchParams.get("recipe"));
  await page.goto(bothCues.href);
  assert.equal((await backToNote.getAttribute("href")).includes("returnRecipe="), false);
  await activate(backToNote);
  await selected.getByText("Start the hook on this attack.", { exact: true }).waitFor();
  await selected.and(page.locator(":focus")).waitFor();
  assert.equal(await page.getByLabel("Show resolved").isChecked(), true);
  assert.equal(new URL(page.url()).searchParams.get("mix"), source);
  assert.equal(new URL(page.url()).searchParams.get("project"), projectId);
  await assertPausedAt(page, 3.2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const originalPoster = await samplePoster(page.getByRole("link", { name: /Attack exposure/ }));
  await rail.getByRole("button", { name: /note at 0:06$/ }).click();
  await fromNote.click();
  await assertRange(page, 5.5, 6);
  await tool(page,"Export");await page.getByLabel("Visualizer name").fill("Final sample");
  await button(page, "Save visualizer").click();
  await page.waitForURL(url => url.searchParams.has("recipe"));
  await activate(backToNote);
  await selected.getByText("Use the tail of this take.", { exact: true }).waitFor();
  await assertPausedAt(page, 6);
  const gallery = page.getByRole("region", { name: "Saved visualizers" });
  const titles = gallery.locator(".saved-visualizer strong:visible");
  const originalTitles = ["Final sample", "Attack phase", "Attack ink", "Attack exposure"];
  assert.deepEqual(await titles.allTextContents(), originalTitles);
  assert.equal(await gallery.getByRole("button", { name: /^Show (all|fewer)\b/ }).count(), 0,
    "Four recipes need no disclosure");

  const wrongMix = new URL(noteUrl);
  wrongMix.pathname = "/try/visualizer/" + revision;
  await page.goto(wrongMix.href);
  await page.getByRole("heading", { name: "Unable to open visualizer" }).waitFor();
  const back = new URL(await link(page, "Return to source mix").getAttribute("href"), origin);
  assert.equal(back.searchParams.get("mix"), revision);
  assert.equal(await button(page, "Save visualizer").count(), 0);

  const missingReturn = new URL(noteReturn);
  missingReturn.searchParams.set("mix", revision);
  await page.goto(missingReturn.href);
  await page.getByText("This note is no longer available on this mix.", { exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), revision);
  assert.equal(await selected.count(), 0);
  await assertPausedAt(page, 0);
  await link(page, "Make visualizer").click();
  await link(page, "Back to library").waitFor();
  assert.equal(await backToNote.count(), 0);

  await page.goto(revisionPage);
  const third = await upload(page, tone(0.375, 4500), true);
  assert.notEqual(third, revision);
  const shortMixPage = page.url();
  await addNote(page, 0.2, "Keep this short transition.");
  await rail.getByRole("button", { name: /note at 0:00\.20/ }).click();
  await fromNote.click();
  await assertRange(page, 0, 0.375);
  await tool(page,"Export");await page.getByLabel("Visualizer name").fill("Short transition");
  await button(page, "Save visualizer").click();
  await page.waitForURL(url => url.searchParams.has("recipe"));
  await page.addInitScript(() => {
    window.galleryAudio = { reads: [], plays: 0 };
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === "audio") window.galleryAudio.reads.push(key);
      return get.call(this, key);
    };
    document.addEventListener("play", () => window.galleryAudio.plays++, true);
  });
  await page.goto(shortMixPage);
  await assertPausedAt(page, 0);
  const allTitles = ["Short transition", ...originalTitles];
  const expand = button(gallery, "Show all 5 visualizers");
  const collapse = button(gallery, "Show fewer visualizers");
  assert.deepEqual(await titles.allTextContents(), allTitles.slice(0, 4));
  assert.equal(await expand.getAttribute("aria-expanded"), "false");
  await activate(expand);
  assert.deepEqual(await titles.allTextContents(), allTitles);
  assert.equal(await gallery.getByRole("searchbox").count(), 0, "Five artworks need no search field");
  assert.equal(await collapse.first().getAttribute("aria-expanded"), "true");
  await activate(collapse.last());
  await assertFocusedInView(page, expand);
  assert.deepEqual(await titles.allTextContents(), allTitles.slice(0, 4));
  await activate(expand);
  const samples = [];
  for (const [style, name] of looks) {
    const row = gallery.getByRole("link", { name: new RegExp(name) });
    const target = new URL(await row.getAttribute("href"), origin);
    assert.equal(target.pathname, noteUrl.pathname);
    const sample = await samplePoster(row);
    for (const previous of samples) {
      const meanDifference = sample.reduce((sum, value, i) => sum + Math.abs(value - previous[i]), 0) / sample.length;
      assert.ok(meanDifference > 5, style + " should have a visibly distinct composition");
    }
    samples.push(sample);
  }
  assert.deepEqual(samples[0], originalPoster, "A later revision must leave the original recipe artwork unchanged");
  const galleryAudio = await page.evaluate(() => window.galleryAudio);
  assert.deepEqual([...new Set(galleryAudio.reads)], [third], "Browsing artwork must read only the selected mix audio");
  assert.equal(galleryAudio.plays, 0);
  await assertPausedAt(page, 0);
  const originalLook = gallery.getByRole("link", { name: /Attack exposure/ });
  await originalLook.scrollIntoViewIfNeeded();
  const poster = await originalLook.locator("canvas").boundingBox();
  const row = await originalLook.boundingBox();
  const position = { x: poster.x + poster.width / 2 - row.x, y: poster.y + poster.height / 2 - row.y };
  if (engine === "webkit") await originalLook.tap({ position });
  else await originalLook.click({ position });
  await page.waitForURL(url => url.pathname === noteUrl.pathname && url.searchParams.get("recipe") === recipe);
  await assertRange(page, 3.2, 6);
  const backToGallery = link(page, "Back to gallery");
  const studio = new URL(page.url());
  assert.equal(studio.searchParams.get("returnRecipe"), recipe);
  const galleryReturn = new URL(await backToGallery.getAttribute("href"), origin);
  assert.equal(galleryReturn.searchParams.get("returnRecipe"), recipe);
  assert.equal(galleryReturn.searchParams.get("mix"), source);
  assert.equal(galleryReturn.searchParams.get("project"), projectId);
  await tool(page,"Look");assert.equal(await page.getByLabel("Visual style").inputValue(),"halation");
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  const digest = await page.locator("audio").evaluate(async el => {
    if (!el.currentSrc.startsWith("blob:")) throw new Error("Expected a local guest recording");
    const data = await (await fetch(el.currentSrc)).arrayBuffer();
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), byte => byte.toString(16).padStart(2, "0")).join("");
  });
  assert.equal(digest, createHash("sha256").update(audio).digest("hex"));
  const canvas = page.getByRole("img", { name: /Halation audio-reactive visualizer/ });
  assert.ok(await canvas.evaluate(el => {
    const { data } = el.getContext("2d").getImageData(0, 0, el.width, el.height);
    return new Set(new Uint32Array(data.buffer).filter((_, i) => i % 191 === 0)).size > 16;
  }), "The saved preset should render a populated frame");

  // Browser Back restores the gallery as viewed, including a revision newer than the artwork.
  await page.goBack();
  await assertFocusedInView(page, originalLook);
  assert.deepEqual(await titles.allTextContents(), allTitles);
  assert.equal(new URL(page.url()).searchParams.get("mix"), third);
  assert.equal(new URL(page.url()).searchParams.get("project"), projectId);
  await activate(originalLook);
  await backToGallery.waitFor();

  const name = page.getByLabel("Visualizer name");
  await tool(page,"Export");await name.fill("Alternate exposure");
  page.once("dialog", dialog => dialog.dismiss());
  await activate(backToGallery);
  assert.equal(await name.inputValue(), "Alternate exposure");
  await button(page, "Save as a new visualizer").click();
  await page.waitForURL(url => url.searchParams.get("recipe") !== recipe && url.searchParams.has("recipe"));
  await page.reload();
  await activate(backToGallery);
  await assertFocusedInView(page, originalLook);
  assert.equal(await titles.count(), 6, "The previously hidden source artwork should be revealed");
  assert.equal(new URL(page.url()).searchParams.get("mix"), source);
  assert.equal(new URL(page.url()).searchParams.get("project"), projectId);
  await activate(collapse.last());
  await assertFocusedInView(page, button(gallery, "Show all 6 visualizers"));
  assert.equal(await titles.count(), 4, "The completed return must not force the gallery back open");

  const firstLook = gallery.getByRole("link", { name: /Short transition/ });
  await activate(firstLook);
  await activate(backToGallery);
  await assertFocusedInView(page, firstLook);
  assert.equal(await titles.count(), 4);
  assert.equal(new URL(page.url()).searchParams.get("mix"), third);

  galleryReturn.searchParams.set("mix", third);
  await page.goto(galleryReturn.href);
  const galleryHeading = gallery.getByRole("heading", { name: /Visualizers/ });
  await assertFocusedInView(page, galleryHeading);
  assert.equal(await titles.count(), 4, "A different mix cannot claim the recipe");

  const missingStudio = new URL(studio), missingId = randomUUID();
  missingStudio.searchParams.set("recipe", missingId);
  missingStudio.searchParams.set("returnRecipe", missingId);
  await page.goto(missingStudio.href);
  await page.getByRole("heading", { name: "Unable to open visualizer" }).waitFor();
  await activate(backToGallery);
  await assertFocusedInView(page, galleryHeading);
  assert.equal(new URL(page.url()).searchParams.get("mix"), source);
  studio.searchParams.delete("returnRecipe");
  await page.goto(studio.href);
  await link(page, "Back to library").waitFor();
  assert.equal(await backToGallery.count(), 0);
  // An app-level motion preference also reaches an already-open studio. A
  // producer can opt into this preview without a palette change undoing it.
  const animation = page.getByRole("checkbox", { name: "Animate preview" });
  assert.equal(await animation.isChecked(), false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await animation.and(page.locator(":checked")).waitFor();
  const settings = await context.newPage();
  await settings.goto(new URL("/settings/appearance?guest=1", origin).href);
  await settings.getByRole("checkbox", { name: /Reduce interface motion/ }).check();
  await animation.and(page.locator(":not(:checked)")).waitFor();
  await animation.check();
  await settings.getByRole("radio", { name: "Graphite" }).check();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "graphite");
  assert.ok(await animation.isChecked(), "Changing palette must preserve explicit animation");
  await settings.close();
  await page.reload();
  await animation.waitFor();
  assert.equal(await animation.isChecked(), false, "A fresh studio honors the saved preference");
  // Grow the same collection through the studio, then find a look by its name,
  // preset and original mix from a more recent revision.
  for (const title of ["Dusk étude", "Afterimage", "Crossfade"]) {
    const previous = page.url();
    await tool(page,"Export");await name.fill(title);
    await button(page, "Save as a new visualizer").click();
    await page.waitForURL(url => url.href !== previous && url.searchParams.has("recipe"));
  }
  await page.goto(shortMixPage);
  const showNine = button(gallery, "Show all 9 visualizers");
  const search = gallery.getByRole("searchbox", { name: "Find saved visualizers" });
  await activate(showNine);
  if (engine === "chromium") {
    await search.and(page.locator(":focus")).waitFor();
    await gallery.getByText("Press ↓ for the first result.", { exact: true }).waitFor();
  }
  assert.match(await search.evaluate(input =>
    document.getElementById(input.getAttribute("aria-describedby")).textContent), /first result/);
  await search.fill("  ETUDE   halation earlier ");
  assert.deepEqual(await titles.allTextContents(), ["Dusk étude"]);
  await gallery.getByRole("status").getByText("1 of 9 visualizers", { exact: true }).waitFor();
  await search.fill("mix 1");
  assert.equal(await titles.count(), 8, "A portrait aspect must not match another source mix number");
  await search.fill("unrecorded");
  await gallery.getByText("No matching visualizers", { exact: true }).waitFor();
  await activate(button(gallery, "Clear search"));
  assert.equal(await search.inputValue(), "");
  assert.equal(await titles.count(), 9);
  await search.fill("exposure attack");
  await search.press("ArrowDown");
  await assertFocusedInView(page, originalLook);
  await activate(originalLook);
  await assertRange(page, 3.2, 6);
  await activate(backToGallery);
  await assertFocusedInView(page, originalLook);
  assert.equal(await search.inputValue(), "exposure attack");
  assert.equal(await titles.count(), 1);
  assert.equal(new URL(page.url()).searchParams.get("mix"), source);
  await activate(collapse.last());
  await assertFocusedInView(page, showNine);
  assert.equal(await titles.count(), 4);
  assert.deepEqual(cloudWrites, []);
  assert.deepEqual(errors, []);

  const stranger = await browser.newPage();
  await stranger.goto(noteUrl.href);
  await stranger.getByRole("heading", { name: "Unable to open visualizer" }).waitFor();
  assert.equal(await stranger.locator("audio").count(), 0, "Guest audio must stay in the source browser");
}

async function main() {
  const origin = process.argv[2] || "http://127.0.0.1:3259";
  const engine = process.argv[3] || "chromium";
  // Chromium's silent output device keeps the media clock running on headless hosts.
  const browser = engine === "chromium"
    ? await chromium.launch({ args: ["--disable-audio-output"] })
    : await webkit.launch();
  try {
    await check(browser, origin, engine);
    console.log(engine + " passed note return, silent previews, source-bound gallery round trips, missing artwork, standalone recipes and guest isolation.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
