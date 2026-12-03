// Uses the same isolated Playwright + axe-core install as the track-sheet checks.
const assert = require("node:assert/strict");
const { chromium, devices, firefox, webkit } = require("playwright-core");

const button = (root, name) => root.getByRole("button", { name, exact: true });
const arrangement = page => page.getByRole("dialog", { name: "Arrange tracks", exact: true });
const cuts = ["Opening Cut", "Bridge Cut", "Closing Cut"];

async function sheetOrder(page, titles) {
  await page.waitForFunction(expected => {
    const visible = Array.from(document.querySelectorAll(".sheet-title-block strong"), el => el.textContent);
    return visible.length === expected.length && visible.every((title, index) => title === expected[index]);
  }, titles);
}

async function assertActionsInView(dialog, names) {
  for (const name of names) {
    const visible = await button(dialog, name).evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight;
    });
    assert.ok(visible, name + " fell outside the viewport");
  }
}

async function addSample(page, title, name) {
  await button(page, "Add tracks").click();
  const form = page.getByRole("dialog");
  await button(form, "Use sample audio").click();
  await form.getByLabel("Track title", { exact: true }).fill(title);
  await button(form, "Add to library").click();
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  const trackId = new URL(page.url()).searchParams.get("track");
  assert.ok(trackId);
  await button(page.getByRole("navigation", { name: "Breadcrumb" }), name).click();
  return trackId;
}

async function createSampleProject(page, projectName, titles) {
  await button(page, "+ New project").click();
  const projectForm = page.getByRole("dialog");
  await projectForm.getByLabel("Project name").fill(projectName);
  await button(projectForm, "Create project").click();
  await page.getByRole("heading", { name: projectName, exact: true }).waitFor();
  const projectId = new URL(page.url()).searchParams.get("project");
  assert.ok(projectId);
  const ids = [];
  for (const title of titles) ids.push(await addSample(page, title, projectName));
  await sheetOrder(page, titles);
  return { projectId, ids, projectName };
}

async function checkProjectOrder(page) {
  const { projectId, ids, projectName } = await createSampleProject(page, "Playback sequence", cuts);

  // Arranging always uses the whole project, even when the sheet is filtered.
  const search = page.getByLabel("Search library", { exact: true });
  const sort = page.getByLabel("Sort tracks", { exact: true });
  const arrange = button(page, "Arrange tracks");
  const dialog = arrangement(page);
  const earlier = button(dialog, "Move Closing Cut earlier");
  await sort.selectOption("title");
  await search.fill("Bridge");
  await sheetOrder(page, [cuts[1]]);
  await arrange.click();
  await earlier.click();
  await button(dialog, "Cancel").click();
  await sheetOrder(page, [cuts[1]]);
  assert.equal(await sort.inputValue(), "title");

  await search.fill("");
  await sort.selectOption("project");
  await button(page, "Play latest mix of Bridge Cut").click();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return audio && !audio.paused && audio.currentTime > 0;
  });
  await arrange.click();
  await earlier.focus();
  await page.keyboard.press("Enter");
  await earlier.click();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const issues = await dialog.evaluate(async el => {
    const result = await window.axe.run(el);
    return result.violations.map(rule => ({ id: rule.id, targets: rule.nodes.map(node => node.target) }));
  });
  assert.deepEqual(issues, [], "Arrange tracks accessibility");
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.setViewportSize({ width: 568, height: 320 });
  const visibleRows = await dialog.getByRole("list", { name: "Listening order" }).evaluate(list => {
    const bounds = list.getBoundingClientRect();
    return Array.from(list.children).filter(row => {
      const rect = row.getBoundingClientRect();
      return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    }).length;
  });
  assert.ok(visibleRows >= 2, "Short landscape must show neighboring tracks while arranging");
  await assertActionsInView(dialog, ["Cancel", "Save order"]);
  await button(dialog, "Save order").click();
  await dialog.waitFor({ state: "hidden" });
  const saved = [cuts[2], cuts[0], cuts[1]];
  await sheetOrder(page, saved);
  assert.ok(await page.locator("audio").evaluate(el => !el.paused), "Moving a track interrupted playback");
  await page.reload();
  await sheetOrder(page, saved);
  assert.equal(await sort.inputValue(), "project");
  return { projectId, ids, projectName };
}

async function checkConcurrentEditors(page) {
  const second = await page.context().newPage();
  try {
    await second.goto(page.url());
    await button(page, "Arrange tracks").click();
    const dialog = arrangement(page);
    await button(dialog, "Move Opening Cut earlier").click();
    await button(second, "Arrange tracks").click();
    const otherDialog = arrangement(second);
    await button(otherDialog, "Move Bridge Cut earlier").click();
    await button(otherDialog, "Save order").click();
    await otherDialog.waitFor({ state: "hidden" });
    const winningOrder = [cuts[2], cuts[1], cuts[0]];
    await sheetOrder(second, winningOrder);

    const reload = button(dialog, "Reload order");
    await reload.waitFor();
    await assertActionsInView(dialog, ["Reload order", "Cancel", "Save order"]);
    assert.equal(await button(dialog, "Save order").isDisabled(), true);
    await reload.focus();
    await page.keyboard.press("Enter");
    await reload.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.matches("dialog .order-move"));
    assert.equal(await button(dialog, "Save order").isDisabled(), true);
    await button(dialog, "Cancel").click();
    await sheetOrder(page, winningOrder);
  } finally {
    await second.close();
  }
}

async function main() {
  const origin = new URL(process.argv[2] || "http://127.0.0.1:3250");
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const context = await browser.newContext(engine === "webkit" ? devices["iPhone 13"] : {
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    context.setDefaultTimeout(12000);
    const errors = [];
    context.on("weberror", event => errors.push(event.error().message));
    context.on("request", req => {
      const url = new URL(req.url());
      if (url.hostname.endsWith(".supabase.co") || url.pathname.startsWith("/api/")) errors.push(url.pathname);
    });
    await page.goto(new URL("/try", origin).href);
    await checkProjectOrder(page);
    await checkConcurrentEditors(page);
    assert.deepEqual(errors, []);
    console.log("Passed project order, filtered editing, keyboard moves, uninterrupted playback, reload and conflicting edits.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkProjectOrder, createSampleProject };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
