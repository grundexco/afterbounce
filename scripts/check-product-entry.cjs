const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

const origin = new URL(process.argv[2] || "http://127.0.0.1:3277");
const snapshots = process.env.AFTERBOUNCE_ENTRY_SNAPSHOTS;
const title = "Every version, from first loop to final bounce.";
const project = "Melody to master sessions";
const sampleNote =
  "Could the low end come up here? The drums are in, but this section still feels light.";
const testNote = "This review belongs in the sample workspace.";
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const heading = (page, name) => page.getByRole("heading", { name, exact: true });

async function noOverflow(page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  assert.ok(fits, "Unexpected overflow at " + page.url());
}

async function home(page, narrow) {
  await page.goto(new URL("/", origin).href);
  await heading(page, title).waitFor();
  assert.equal(await button(page, "Add tracks").count(), 0);
  await noOverflow(page);
  if (snapshots)
    await page.screenshot({
      path: snapshots + (narrow ? "/home-phone.png" : "/home-desktop.png"),
      fullPage: true,
    });
  const gap = await page.evaluate(() => {
    const text = document.createRange();
    text.selectNodeContents(document.querySelector(".landing-track h2"));
    return document.querySelector(".landing-turntable").getBoundingClientRect().left -
      text.getBoundingClientRect().right;
  });
  assert.ok(gap > 0, "The record must never sit behind the title");
  const level = page.getByRole("slider", { name: "Sample volume" });
  await level.fill("0.42");
  await button(page, "Mute sample").click();
  assert.equal(await level.inputValue(), "0");
  await button(page, "Unmute sample").click();
  assert.equal(await level.inputValue(), "0.42");
  const play = button(page, "Play sample");
  await page.locator(".landing-transport button:enabled").waitFor();
  await play.focus();
  await play.press("Enter");
  await page.waitForFunction(() => document.querySelector(".landing audio").currentTime > 0.15);
  await button(page, "Pause sample").click();
  await page.getByRole("slider", { name: "Sample position" }).fill("5");
  await page.waitForFunction(
    () => Math.abs(document.querySelector(".landing audio").currentTime - 5) < 0.1,
  );
  const arrangement = button(page, "Drum arrangement");
  const master = button(page, "Final master");
  await arrangement.click();
  assert.equal(await arrangement.getAttribute("aria-pressed"), "true");
  assert.equal(await page.getByRole("slider", { name: "Sample position" }).inputValue(), "5");
  await play.click();
  const activeAudio = page.locator(".landing audio");
  await page.waitForFunction(() => {
    const audio = document.querySelector(".landing audio");
    return audio.currentSrc.includes("/original?") && !audio.paused && audio.currentTime > 5;
  });
  const cue = await activeAudio.evaluate((audio) => audio.currentTime);
  await master.click();
  await page.waitForFunction((previous) => {
    const audio = document.querySelector(".landing audio");
    return (
      audio.currentSrc.includes("/revision?") && !audio.paused && audio.currentTime >= previous - 0.08
    );
  }, cue);
  assert.equal(await master.getAttribute("aria-pressed"), "true");
  await button(page, "Pause sample").click();
  if (narrow) {
    const transform = await page
      .locator(".landing-disc")
      .evaluate((disc) => getComputedStyle(disc).transform);
    assert.equal(transform, "none");
  }
  await page.getByRole("link", { name: "Try the demo" }).waitFor();
  await page.goto(new URL("/demo/workspace", origin).href);
  await heading(page, "Demo library").waitFor();
}

async function sampleTrack(page) {
  await page
    .getByRole("region", { name: "Your projects" })
    .getByRole("button", { name: new RegExp(project) })
    .click();
  await heading(page, project).waitFor();
  await button(page, "Open track Melody to master").click();
  await heading(page, "Melody to master").waitFor();
  await page
    .getByRole("group", { name: "Mix history" })
    .getByRole("button", { name: /Final master Latest/ })
    .waitFor();
  assert.equal(await button(page, "Upload revision").count(), 0);
  assert.equal(await button(page, "Share track").count(), 0);
  await noOverflow(page);
}

async function main() {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    for (const narrow of [false, true]) {
      const context = await browser.newContext({
        viewport: narrow ? { width: 390, height: 844 } : { width: 1380, height: 960 },
        isMobile: narrow,
        hasTouch: narrow,
        reducedMotion: narrow ? "reduce" : "no-preference",
      });
      const page = await context.newPage();
      const errors = [];
      const requests = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => requests.push(req));
      await home(page, narrow);
      await sampleTrack(page);
      await button(page, "Approve this mix").click();
      await button(page, "Remove approval").waitFor();
      if (snapshots)
        await page.screenshot({
          path: snapshots + (narrow ? "/demo-phone.png" : "/demo-desktop.png"),
          fullPage: true,
        });
      await button(page, /Review next note.*Drum arrangement/).click();
      await page.locator(".comment").getByText(sampleNote).waitFor();
      await page
        .getByRole("region", { name: "Selected note" })
        .getByRole("button", { name: "Compare this note with latest" })
        .click();
      const compare = page.getByRole("dialog", { name: "Compare mixes" });
      await compare.getByRole("button", { name: "Play comparison" }).click();
      await compare.getByRole("button", { name: "Pause comparison" }).waitFor();
      if (snapshots && !narrow) await page.screenshot({ path: snapshots + "/compare-desktop.png" });
      await page.keyboard.press("Escape");
      await compare.waitFor({ state: "hidden" });
      await page.getByRole("textbox", { name: "Your name" }).fill("Demo QA");
      await page.getByRole("textbox", { name: "Comment" }).fill(testNote);
      await button(page, "Post note").click();
      await page.locator(".comment").getByText(testNote).waitFor();
      await page.reload();
      await page.locator(".comment").getByText(testNote).waitFor();
      await button(page, "Open current mix").click();
      await button(page, "Remove approval").waitFor();
      assert.equal(await page.locator(".comment").getByText(testNote).count(), 0);
      assert.ok(
        !requests.some(
          (req) => new URL(req.url()).pathname.startsWith("/api/") || req.method() === "POST",
        ),
        "The sample workspace must stay off the account and upload APIs",
      );
      await page.goto(new URL("/try", origin).href);
      await heading(page, "Your library").waitFor();
      await page
        .getByText(/upload|import|empty|add tracks/i)
        .last()
        .waitFor();
      assert.equal(await button(page, "Open track Melody to master").count(), 0);
      assert.deepEqual(errors, []);
      if (!narrow) {
        const fresh = await browser.newPage();
        await fresh.goto(new URL("/demo/workspace", origin).href);
        await sampleTrack(fresh);
        await button(fresh, /Review next note.*Drum arrangement/).click();
        await fresh.locator(".comment").getByText(sampleNote).waitFor();
        assert.equal(await fresh.locator(".comment").getByText(testNote).count(), 0);
        await fresh.close();
      }
      await context.close();
    }
    const recovery = await browser.newPage();
    await recovery.route("**/lab-audio/melody.mp3", (route) => route.abort());
    await recovery.goto(new URL("/", origin).href);
    await button(recovery, "Play sample").click();
    await recovery.getByText("Couldn’t load this mix. Press play to retry.").waitFor();
    await recovery.unroute("**/lab-audio/melody.mp3");
    await button(recovery, "Play sample").click();
    await recovery.waitForFunction(() => document.querySelector(".landing audio").currentTime > 0.15);
    await recovery.getByRole("link", { name: /^Sign in/ }).click();
    await heading(recovery, "Welcome back").waitFor();
    const password = recovery.getByLabel("Password", { exact: true });
    await password.fill("temporary input");
    assert.equal(await password.getAttribute("type"), "password");
    await button(recovery, "Show password").click();
    assert.equal(await password.getAttribute("type"), "text");
    assert.equal(await password.getAttribute("autocomplete"), "current-password");
    await button(recovery, "Hide password").press("Enter");
    assert.equal(await password.getAttribute("type"), "password");
    assert.equal(await password.inputValue(), "temporary input");
    await button(recovery, "Show password").click();
    await button(recovery, "Create an account").click();
    assert.equal(await password.getAttribute("type"), "password");
    assert.equal(await password.inputValue(), "");
    await button(recovery, "Back to sign in").click();
    assert.equal(await password.getAttribute("type"), "password");
    const blocked = await browser.newPage();
    await blocked.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException("Storage unavailable", "SecurityError");
      };
    });
    await blocked.goto(new URL("/demo/workspace", origin).href);
    await heading(blocked, "Sample project unavailable").waitFor();
    assert.equal(await button(blocked, "Add tracks").count(), 0);
    console.log(
      "Passed desktop and mobile product entry, keyboard playback, audio retry, project and mix history, compare, note isolation and sign-in entry.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
