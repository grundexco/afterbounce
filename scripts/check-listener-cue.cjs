// Use the QA-only Playwright install and a disposable local producer workspace.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { chromium, firefox, webkit } = require("playwright-core");
const { upload } = require("./check-mix-approval.cjs");

async function captureWhilePlaying(page, control, touch) {
  const audio = page.locator("audio");
  // A busy browser can deliver timeupdate late. Keep native playback running and
  // record the media clock on the trusted click, before React handles the action.
  const start = await audio.evaluate(el => {
    window.holdCueUpdates = event => event.stopImmediatePropagation();
    document.addEventListener("timeupdate", window.holdCueUpdates, true);
    return el.currentTime;
  });
  try {
    await page.waitForFunction(from => document.querySelector("audio").currentTime >= from + 0.55, start);
    await control.evaluate(button => button.addEventListener("click", () => {
      window.clickedCueTime = document.querySelector("audio").currentTime;
    }, { once: true, capture: true }));
    if (touch) await control.tap();
    else await control.press("Enter");
    return await page.evaluate(() => window.clickedCueTime);
  } finally {
    await page.evaluate(() => document.removeEventListener("timeupdate", window.holdCueUpdates, true));
  }
}

async function checkListenerCue(page, shareUrl) {
  await page.goto(shareUrl);
  const audio = page.locator("audio");
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  const mix = await audio.evaluate(el => new URL(el.currentSrc).pathname.split("/").pop());
  const seek = page.getByRole("slider", { name: "Playback position", exact: true });
  const pin = page.getByRole("button", { name: /^Note at / });
  const author = page.getByRole("textbox", { name: "Your name", exact: true });
  const draft = page.getByRole("textbox", { name: "Comment", exact: true });
  const post = page.getByRole("button", { name: "Post note", exact: true });
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  assert.match(await seek.getAttribute("aria-valuetext") || "", /\d+:\d{2}.*\d+:\d{2}/);
  await seek.fill("2");
  await seek.press("ArrowRight");
  assert.ok(Math.abs(Number(await seek.inputValue()) - 2.1) < 0.01);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const firstTime = await captureWhilePlaying(page, pin, touch);
  await author.and(page.locator(":focus")).waitFor();
  // A reviewer can also write first. Native validation should identify the
  // missing name on submit while preserving the already-pinned draft.
  await draft.fill("Keep this note while I add my name.");
  await post.click();
  await author.and(page.locator(":focus")).waitFor();
  assert.equal(await author.evaluate(input => input.validity.valueMissing), true);
  assert.equal(await draft.inputValue(), "Keep this note while I add my name.");
  await author.fill("QA listener");
  const sample = randomUUID().slice(0, 8);

  async function postAt(body, expectedTime) {
    await draft.fill(body);
    const pinned = page.locator(".composer-cue time");
    const shown = await pinned.innerText();
    assert.match(shown, /\d+:\d{2}/);
    // A pinned draft must survive a resize, further seeking and typing.
    await page.setViewportSize({ width: 844, height: 390 });
    await seek.fill("9");
    assert.equal(await draft.inputValue(), body);
    assert.equal(await pinned.innerText(), shown);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const [saved] = await Promise.all([
      page.waitForResponse(res => res.request().method() === "POST" && new URL(res.url()).pathname.endsWith("/comments")),
      post.press("Enter"),
    ]);
    assert.ok(saved.ok(), "The listener note did not save");
    const submitted = saved.request().postDataJSON();
    assert.equal(submitted.version_id, mix);
    assert.equal(submitted.body, body);
    assert.ok(Math.abs(submitted.time - expectedTime) < 0.12,
      "Pinned " + submitted.time + "s, media clock at activation was " + expectedTime + "s");
    const row = page.locator(".comment").filter({ hasText: body });
    await row.waitFor();
    await row.locator("button.timestamp:focus").waitFor();
    return row.locator("button.timestamp");
  }

  const savedCue = await postAt("Check the synthetic downbeat " + sample, firstTime);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await seek.fill("0");
  await savedCue.press("Enter");
  await page.waitForFunction(time => {
    const el = document.querySelector("audio");
    return !el.paused && el.currentTime >= time - 0.12 && el.currentTime < time + 1;
  }, firstTime);
  assert.equal(await audio.evaluate(el => new URL(el.currentSrc).pathname.split("/").pop()), mix);

  await page.setViewportSize({ width: 390, height: 844 });
  await pin.click();
  await draft.and(page.locator(":focus")).waitFor();
  await draft.fill("Check the synthetic pickup " + sample);
  await seek.fill("4");
  const retime = page.locator(".composer").getByRole("button", { name: /playhead/i });
  const revisedTime = await captureWhilePlaying(page, retime, touch);
  await postAt(await draft.inputValue(), revisedTime);
}

async function main() {
  const origin = new URL(process.argv[2] || "http://127.0.0.1:3260");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname), "Use a disposable local producer server");
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const owner = await browser.newPage();
    const listener = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    listener.setDefaultTimeout(15000);
    await owner.goto(origin.href);
    const source = await owner.request.get(new URL("/demo/audio/original", origin).href);
    assert.ok(source.ok());
    await upload(owner, await source.body(), false);
    await owner.getByRole("button", { name: "Share track", exact: true }).click();
    const dialog = owner.getByRole("dialog");
    const access = dialog.getByLabel("Track link access");
    await access.selectOption("link");
    await dialog.getByRole("button", { name: "Create listening link" }).click();
    const path = await dialog.getByRole("link", { name: "Open listening room" }).getAttribute("href");
    try {
      await checkListenerCue(listener, new URL(path, origin).href);
    } finally {
      await access.selectOption("restricted");
      await dialog.getByRole("button", { name: "Turn off track link" }).click();
      await dialog.getByText("This track has no listening link.").waitFor();
    }
    console.log("Passed signed-out listener cue capture, retiming, exact-mix replay and rotated phone layout.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkListenerCue };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
