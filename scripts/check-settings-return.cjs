// Run with the QA-only Playwright installation used by the track sheet checks.
const assert = require("node:assert/strict");
const { chromium, devices, webkit } = require("playwright-core");
const { createSampleProject } = require("./check-project-order.cjs");
const { upload } = require("./check-mix-approval.cjs");

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const params = page => new URL(page.url()).searchParams;
const title = "Relay";
const note = "Shorten the synthetic drum hit.";
const projectName = "Settings return project";

async function selectAccountItem(page, name) {
  const item = page.getByRole("menuitem", { name, exact: true });
  if (!(await item.isVisible())) await page.getByRole("button", { name: /^Account menu for/ }).click();
  await item.click();
}

async function visitAppearance(page) {
  await selectAccountItem(page, "Settings");
  const appearance = page.getByRole("link", { name: "Appearance", exact: true });
  if (!new URL(page.url()).pathname.endsWith("/appearance")) await appearance.click();
  await page.getByRole("heading", { name: "Appearance", exact: true }).waitFor();
}

async function audioDigest(page) {
  return page.locator("audio").evaluate(async el => {
    const data = await (await fetch(el.currentSrc)).arrayBuffer();
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash)).join(",");
  });
}

async function checkSettingsReturn(page, origin) {
  const { projectId, ids } = await createSampleProject(page, projectName, [title, "Closing Cut"]);
  const row = page.getByRole("listitem", { name: title, exact: true });
  const search = page.getByLabel("Search library", { exact: true });
  const sort = page.getByLabel("Sort tracks", { exact: true });
  const sheetSeek = row.getByRole("slider", { name: "Seek latest mix of " + title });
  await sort.selectOption("title");
  await search.fill(title);
  await button(row, "Play latest mix of " + title).click();
  await page.waitForFunction(() => document.querySelector("audio")?.currentTime > 0);
  await button(row, "Pause latest mix of " + title).click();
  await sheetSeek.fill("3.5");

  await visitAppearance(page);
  await page.getByRole("radio", { name: "Graphite", exact: true }).check();
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await page.getByRole("link", { name: /Back to project/i }).click();
  await page.getByRole("heading", { name: projectName, exact: true }).waitFor();
  assert.equal(params(page).get("project"), projectId);
  assert.equal(params(page).get("track"), null);
  assert.equal(await search.inputValue(), title);
  assert.equal(await sort.inputValue(), "title");
  assert.equal(await page.getByRole("listitem", { name: "Closing Cut", exact: true }).count(), 0);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "graphite");
  assert.equal(Number(await sheetSeek.inputValue()), 3.5);
  assert.ok(await page.locator("audio").evaluate(el => el.paused), "Returning started sheet audio");
  await button(row, "Resume at 0:03.50, latest mix of " + title).click();
  await page.waitForFunction(() => {
    const el = document.querySelector("audio");
    return el && !el.paused && el.currentTime >= 3.48 && el.currentTime < 4.7;
  });

  await button(row, "Open track " + title).click();
  const original = params(page).get("mix");
  assert.ok(original);
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  const originalDigest = await audioDigest(page);
  const draft = page.getByRole("textbox", { name: "Comment", exact: true });
  const seek = page.getByLabel("Playback position", { exact: true });
  await seek.fill("4");
  await button(page, "Note at 0:04").click();
  await draft.fill(note);
  await button(page, "Post note").click();
  await page.locator(".comment").filter({ hasText: note }).waitFor();
  const revision = await page.request.get(new URL("/demo/audio/revision", origin).href);
  assert.equal(revision.status(), 200);
  const latest = await upload(page, await revision.body(), true);
  assert.ok(latest && latest !== original);
  assert.notEqual(await audioDigest(page), originalDigest);
  const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await button(breadcrumbs, projectName).click();
  const earlier = row.getByRole("button", { name: new RegExp(note) });
  await earlier.click();
  const cue = params(page).get("note");
  assert.ok(cue);
  await page.waitForFunction(() => Math.abs(document.querySelector("audio")?.currentTime - 4) < 0.1);
  await seek.fill("7");

  const unsaved = "Keep this private until the room is back.";
  await draft.fill(unsaved);
  const prompt = page.waitForEvent("dialog").then(async dialog => {
    assert.match(dialog.message(), /note/i);
    await dialog.dismiss();
  });
  await Promise.all([prompt, selectAccountItem(page, "Settings")]);
  assert.equal(await draft.inputValue(), unsaved);
  assert.equal(params(page).get("mix"), original);
  await draft.fill("");

  await visitAppearance(page);
  await page.getByRole("link", { name: "Subscription", exact: true }).click();
  await page.getByRole("link", { name: /Back to mix/i }).click();
  await draft.waitFor();
  for (const [key, expected] of Object.entries({ project: projectId, track: ids[0], mix: original, note: cue })) {
    assert.equal(params(page).get(key), expected, "Restored " + key);
  }
  await page.waitForFunction(() => {
    const el = document.querySelector("audio");
    return el?.readyState >= 1 && el.paused && Math.abs(el.currentTime - 7) < 0.1;
  });
  assert.equal(await audioDigest(page), originalDigest);
  assert.equal(await draft.inputValue(), "");
  await button(page, "Back to track sheet").click();
  await earlier.and(page.locator(":focus")).waitFor();
  assert.equal(await search.inputValue(), title);
  assert.equal(await sort.inputValue(), "title");
  await button(row, "Open track " + title).click();
  assert.equal(params(page).get("mix"), latest, "The library still opens the latest mix");
}

async function main() {
  const origin = new URL(process.argv[2] || "http://127.0.0.1:3250");
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, webkit }[engine]).launch();
  try {
    const context = await browser.newContext(engine === "webkit" ? devices["iPhone 13"] : {
      viewport: { width: 1280, height: 800 },
    });
    context.setDefaultTimeout(12000);
    const errors = [];
    context.on("weberror", event => errors.push(event.error().message));
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.hostname.endsWith(".supabase.co") || url.pathname.startsWith("/api/")) errors.push(url.pathname);
    });
    const page = await context.newPage();
    await page.goto(new URL("/try", origin).href);
    await checkSettingsReturn(page, origin);
    await page.goto(new URL("/settings/appearance?guest=1", origin).href);
    await page.getByRole("link", { name: /Back to library/i }).click();
    assert.equal(new URL(page.url()).pathname, "/try");
    assert.equal(new URL(page.url()).search, "", "Direct settings inherited an old return destination");
    assert.deepEqual(errors, []);
    console.log("Passed settings return, filtered project preview, earlier note and playhead, draft protection, sheet focus and guest isolation.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkSettingsReturn };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
