const {tool}=require("./studio-tools.cjs");
// Optional browser checks: install playwright-core in a QA directory, point NODE_PATH
// at its node_modules, then run that package's CLI to install the target browser.
// node scripts/check-responsive.cjs http://localhost:3250 chromium dark
const assert = require("node:assert/strict");
const { chromium, devices, firefox, webkit } = require("playwright-core");

const base = new URL(process.argv[2] || "http://127.0.0.1:3250");
const engine = process.argv[3] || "chromium";
const mode = process.argv[4] || "dark";
const sizes = [[1440, 900], [922, 1100], [768, 768], [568, 320], [390, 844], [320, 568], [1920, 1080]];
const url = (path) => new URL(path, base).href;
const button = (root, name) => root.getByRole("button", { name, exact: true });

async function resize(page, size, surface) {
  const [width, height] = size;
  await page.setViewportSize({ width, height });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(documentWidth <= width + 1, surface + " extends to " + documentWidth + "px at " + width + "px");
}

async function reach(locator) {
  await locator.click({ trial: true });
  const { x, width } = await locator.boundingBox();
  const viewport = locator.page().viewportSize();
  assert.ok(x >= -1 && x + width <= viewport.width + 1, "Control falls outside " + viewport.width + "px: " + await locator.getAttribute("aria-label"));
}

async function sweep(page, surface, target) {
  for (const size of sizes) {
    await resize(page, size, surface);
    await reach(target);
  }
  console.log("Passed", surface, "at", sizes.map(([w, h]) => w + "×" + h).join(", "));
}

async function guestChecks(page) {
  await page.goto(url("/try"));
  await button(page, "Add tracks").click();
  const dialog = page.getByRole("dialog");
  const fixture = await page.request.get(url("/demo/audio/original"));
  assert.equal(fixture.status(), 200);
  await dialog.locator("input[type=file]").setInputFiles({
    name: "Relay.wav", mimeType: "audio/wav", buffer: await fixture.body(),
  });
  const trackTitle = "Relay — Midnight Boulevard Studio Session Drums";
  await dialog.getByLabel("Track title", { exact: true }).fill(trackTitle);
  const mixName = "LeadVocal_MainPass_WithDoubles_01_DRY_MIX_24bit_WetTail_AltRevision_ReleaseReference";
  await dialog.locator("summary").filter({ hasText: "Mix name and tags" }).click();
  await dialog.getByLabel("Mix name", { exact: true }).fill(mixName);
  const add = button(dialog, "Add to library");
  await sweep(page, "upload with a selected file", add);
  await add.click();
  await page.getByRole("heading", { name: trackTitle, exact: true }).waitFor();
  // Choose search as soon as the library opens, before deferred navigation focus.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const search = document.querySelector('input[aria-label="Search library"]');
      if (!search) return;
      observer.disconnect();
      search.focus();
    });
    observer.observe(document.querySelector("main"), { childList: true, subtree: true });
  });
  await button(page, "Guest library").click();

  const search = page.getByLabel("Search library", { exact: true });
  await search.waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await search.evaluate(el => el === document.activeElement), "Returning to the library took focus away from search");
  await page.keyboard.type("Rel");
  const row = button(page, "Open track " + trackTitle);
  for (const size of sizes) {
    await resize(page, size, "populated library");
    assert.equal(await search.inputValue(), "Rel");
    await reach(search);
    await reach(page.getByLabel("Sort tracks", { exact: true }));
    await reach(row);
    assert.ok(await row.getByText(trackTitle, { exact: true }).evaluate(node =>
      node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1),
      "The end of the track title must be visible at " + size.join("×"));
  }
  await row.click();
  await page.getByRole("heading", { name: trackTitle, exact: true }).waitFor();
  await resize(page, [922, 375], "scrolled mix");
  await page.evaluate(() => window.scrollTo(0, 320));
  const trigger = page.getByRole("button", { name: /^Account menu for/ });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const menu = page.getByRole("menu", { name: "Account actions" });
  const profile = menu.getByRole("menuitem", { name: "Producer profile", exact: true });
  await profile.waitFor();
  assert.ok(await page.evaluate(() => scrollY > 100), "Start on a scrolled mix");
  for (const size of [[390, 360], [568, 320], [922, 375], [1440, 900]]) {
    await resize(page, size, "open account menu");
    const bounds = await profile.boundingBox();
    assert.ok(bounds && bounds.y >= -1 && bounds.y + bounds.height <= size[1] + 1,
      "Focused menu item is offscreen after resizing to " + size.join("×"));
    await reach(profile);
    assert.ok(await profile.evaluate(node => node === document.activeElement), "Keyboard focus lost during account menu resize");
  }
  await page.keyboard.press("Escape");
  assert.ok(await trigger.evaluate(node => node === document.activeElement), "Escape should restore account trigger focus");

  const draft = page.getByRole("textbox", { name: "Comment" });
  await page.getByRole("textbox", { name: "Your name" }).fill("Resize tester");
  await draft.fill("Bring the percussion up here.");
  await sweep(page, "selected track and note draft", draft);
  assert.equal(await draft.inputValue(), "Bring the percussion up here.");
  await button(page, "Post note").click();
  await button(page, "Share track").click();
  await sweep(page, "guest sharing dialog", button(dialog, "Close dialog"));
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Make visualizer" }).click();
  await tool(page,"Clip");await page.getByRole("heading", { name: "Hook selection" }).waitFor();
  await sweep(page, "visualizer", page.getByLabel("Preview position", { exact: true }));

  await page.goto(url("/try?view=review"));
  const note = page.getByRole("button", { name: /Bring the percussion up here/ });
  await sweep(page, "review queue", note);
  await note.click();
  await page.getByRole("heading", { name: trackTitle, exact: true }).waitFor();
  // A project name may be one uninterrupted identifier from a producer’s file system.
  const project = "W".repeat(80);
  await button(page, "Move to project").click();
  await button(dialog, "+ New project").click();
  await dialog.getByLabel("Project name").fill(project);
  await button(dialog, "Create project").click();
  await dialog.waitFor({ state: "hidden" });
  // The dialog can close while the refreshed project list is still rendering.
  const folder = page.locator(".track-folder").and(button(page, project));
  await folder.waitFor();
  const trail = page.getByRole("navigation", { name: "Breadcrumb" });
  const save = page.getByRole("link", { name: "Save track to account", exact: true });
  for (const size of [[320, 568], [761, 768], [922, 900]]) {
    await resize(page, size, "mix filed in a long project");
    if (size[0] === 320 && await save.count()) {
      assert.equal((await trail.innerText()).trim(), project, "Only the parent belongs in the compact trail");
      await reach(button(trail, project));
      await reach(save);
    }
    await reach(folder);
    await folder.click();
    await reach(button(dialog, project));
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "Project picker scrolls horizontally");
    await page.keyboard.press("Escape");
  }
  await button(trail, project).click();
  await sweep(page, "long project heading", page.getByRole("heading", { name: project, exact: true }));

  for (const [path, title] of [
    ["/profile", "Profile"], ["/settings/account", "Account"],
    ["/settings/appearance", "Appearance"], ["/settings/subscription", "Subscription"],
  ]) {
    await page.goto(url(path + "?guest=1"));
    await page.getByRole("heading", { name: title, exact: true, level: 1 }).waitFor();
    await sweep(page, title, page.getByRole("link", { name: /Back to library/ }));
  }
}

async function rotatePhone(browser, deviceName) {
  const page = await browser.newPage(devices[deviceName]);
  try {
    await page.goto(url("/try"));
    await button(page, "Add tracks").tap();
    const dialog = page.getByRole("dialog");
    const close = button(dialog, "Close dialog");
    const { width, height } = page.viewportSize();
    await resize(page, [height, width], deviceName + " landscape");
    await close.tap();
    const account = page.getByRole("button", { name: /^Account menu for/ });
    await account.tap();
    await resize(page, [width, height], deviceName + " portrait");
    await page.getByRole("menuitem", { name: "Settings" }).tap();
    await page.getByRole("heading", { name: "Appearance", exact: true }).waitFor();
    console.log(deviceName, "touch upload, rotation, and account navigation passed.");
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await ({ chromium, firefox, webkit }[engine]).launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 922, height: 1100 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(12000);
    await page.addInitScript(value => {
      localStorage.setItem("afterbounce.appearance.v1", JSON.stringify({ mode: value, palette: "amber", motion: "reduce" }));
    }, mode);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await guestChecks(page);
    assert.equal(await page.locator("html").getAttribute("data-mode"), mode);
    assert.deepEqual(errors, []);
    if (engine === "chromium") await rotatePhone(browser, "Pixel 7");
    if (engine === "webkit") await rotatePhone(browser, "iPhone 13");
    console.log(engine, mode, "guest resize checks passed.");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
