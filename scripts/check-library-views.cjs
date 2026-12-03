// Synthetic browser-only library. Uses the isolated browser/axe install from CI.
const assert = require("node:assert/strict");
const { chromium, firefox, webkit } = require("playwright-core");
const { createSampleProject } = require("./check-project-order.cjs");
const { upload } = require("./check-mix-approval.cjs");

const button = (root, name) => root.getByRole("button", { name, exact: true });
const mode = (root, layout) => root.getByRole("radio", { name: "Track " + layout, exact: true });

async function checkLibraryViews(page, origin) {
  const title = "First light", project = "Layout check", text = "Tighten the attack on this hit.";
  await page.goto(new URL("/try", origin).href);
  await createSampleProject(page, project, [title, "Room tone"]);
  const row = page.getByRole("listitem", { name: title, exact: true });
  const sort = page.getByRole("combobox", { name: "Sort tracks", exact: true });
  const search = page.getByRole("textbox", { name: "Search library", exact: true });
  const sourceNote = row.getByRole("button", { name: new RegExp(text) });
  const details = row.getByRole("button", { name: /2 mixes.*1 open note/ });
  const seek = row.getByRole("slider", { name: "Seek latest mix of " + title });
  const audio = page.locator("audio");
  assert.ok(await mode(page, "sheet").isChecked());
  await sort.selectOption("title");
  await search.fill(title);
  await button(row, "Open track " + title).click();
  const first = new URL(page.url()).searchParams.get("mix");
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  const firstUrl = await audio.evaluate(el => el.currentSrc);
  await button(page.getByRole("navigation", { name: "Breadcrumb" }), project).click();
  await button(row, "Open track " + title).click();
  await page.waitForFunction(previous => {
    const el = document.querySelector("audio");
    return el?.readyState >= 1 && el.currentSrc.startsWith("blob:") && el.currentSrc !== previous;
  }, firstUrl);
  assert.equal(await page.getByRole("alert").filter({ hasText: "This mix could not load" }).count(), 0,
    "Reopening a playable recording must not report the old object URL as a playback error");
  await page.getByLabel("Playback position", { exact: true }).fill("2");
  await button(page, "Note at 0:02").click();
  await page.getByRole("textbox", { name: "Comment", exact: true }).fill(text);
  await button(page, "Post note").click();
  await page.locator(".comment").filter({ hasText: text }).waitFor();
  const revision = await page.request.get(new URL("/demo/audio/revision", origin).href);
  assert.ok(revision.ok());
  const latest = await upload(page, await revision.body(), true);
  assert.ok(first && latest && latest !== first);
  await button(page.getByRole("navigation", { name: "Breadcrumb" }), project).click();

  const fullHeight = (await row.boundingBox()).height;
  const timeline = row.getByRole("region", { name: "Timeline comments" });
  assert.equal(await timeline.count(), 0, "An earlier note must not appear on the latest recording");
  await button(row, "Play latest mix of " + title).click();
  await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.25);
  const before = await audio.evaluate(el => {
    window.sheetAudio = el;
    return { time: el.currentTime, src: el.currentSrc };
  });
  await mode(page, "sheet").press("ArrowRight");
  assert.ok(await mode(page, "list").isChecked());
  const after = await audio.evaluate(el => ({ same: el === window.sheetAudio, time: el.currentTime,
    src: el.currentSrc, playing: !el.paused }));
  assert.ok(after.same && after.playing && after.src === before.src && after.time >= before.time);
  assert.ok((await row.boundingBox()).height < fullHeight);
  await button(row, "Pause latest mix of " + title).click();
  await seek.fill("3.5");
  await mode(page, "list").press("ArrowLeft");
  assert.ok(await mode(page, "sheet").isChecked());
  assert.ok(await audio.evaluate(el => el === window.sheetAudio && el.paused && Math.abs(el.currentTime - 3.5) < 0.12));
  await mode(page, "list").check();

  await details.click();
  await row.getByRole("list", { name: "Mix history for " + title }).waitFor();
  await sourceNote.click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
  await page.waitForFunction(() => Math.abs(document.querySelector("audio")?.currentTime - 2) < 0.1);
  await button(page, "Back to track list").click();
  await sourceNote.and(page.locator(":focus")).waitFor();
  assert.equal(await search.inputValue(), title);
  assert.equal(await sort.inputValue(), "title");
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: width <= 390 ? 750 : 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (width === 390 || width === 1280) {
      const issues = await page.evaluate(async () => (await axe.run(".track-panel")).violations.map(v => v.id));
      assert.deepEqual(issues, [], "Track list accessibility at " + width + "px");
    }
  }
  await page.reload();
  await mode(page, "list").waitFor();
  assert.ok(await mode(page, "list").isChecked());
  const otherTab = await page.context().newPage();
  try {
    await otherTab.goto(new URL("/try", origin).href);
    await mode(otherTab, "list").waitFor();
    assert.ok(await mode(otherTab, "list").isChecked());
    await mode(otherTab, "sheet").check();
    await page.waitForFunction(() => document.querySelector('input[value="sheet"]')?.checked);
  } finally {
    await otherTab.close();
  }
  await button(row, "Open track " + title).click();
  await page.getByLabel("Playback position", { exact: true }).fill("1.5");
  await button(page, "Note at 0:01").click();
  const latestNote = "Let this cymbal ring out.";
  await page.getByRole("textbox", { name: "Comment", exact: true }).fill(latestNote);
  await button(page, "Post note").click();
  await page.locator(".comment").filter({ hasText: latestNote }).waitFor();
  await button(page.getByRole("navigation", { name: "Breadcrumb" }), project).click();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    const marker = timeline.getByRole("button", { name: /note at 0:01.50/ });
    await marker.focus();
    await timeline.getByText(latestNote, { exact: true }).waitFor();
    assert.equal(await timeline.getByText(text, { exact: true }).count(), 0);
    const railBox = await timeline.locator(".timeline-note-rail").boundingBox();
    const seekBox = await seek.boundingBox();
    assert.ok(Math.abs(railBox.x - seekBox.x) < 1 && Math.abs(railBox.width - seekBox.width) < 1);
    const tipX = await marker.locator(".timeline-cue-leader path").evaluate(path => {
      const first = path.getPointAtLength(0);
      return new DOMPoint(first.x, first.y).matrixTransform(path.getScreenCTM()).x;
    });
    const duration = Number(await seek.getAttribute("max"));
    assert.ok(Math.abs(tipX - (seekBox.x + 1.5 / duration * seekBox.width)) < 1,
      "The leader points to the audio time when the touch target moves inward");
    await marker.press("Enter");
    await page.waitForFunction(() => {
      const el = document.querySelector("audio");
      return el && !el.paused && el.currentTime >= 1.48 && el.currentTime < 2.25;
    });
    await button(row, "Pause latest mix of " + title).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
}

async function main() {
  const origin = process.argv[2] || "http://127.0.0.1:3250";
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await checkLibraryViews(page, origin);
    assert.deepEqual(errors, []);
    console.log("Passed library layout switching, audio continuity, original feedback, preference persistence and responsive access.");
  } finally {
    await browser.close();
  }
}
module.exports = { checkLibraryViews };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
