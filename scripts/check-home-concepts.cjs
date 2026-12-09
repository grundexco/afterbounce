const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");

const origin = new URL(process.argv[2] || "http://127.0.0.1:3289");
const snapshots = process.env.AFTERBOUNCE_ENTRY_SNAPSHOTS;
const variants = [
  { slug: "press-sheet", label: "Press Sheet", title: "Good mixes take a few plays." },
  { slug: "control-room", label: "Control Room", title: "Hear what changed." },
  { slug: "after-hours", label: "After Hours", title: "Let the track do the talking." },
];

function conceptUrl(slug) {
  return new URL("/welcome/concepts/" + slug, origin).href;
}

async function verifyPlayback(page) {
  const audio = page.locator(".landing-player audio");
  const play = page.getByRole("button", { name: "Play sample" });
  const pause = page.getByRole("button", { name: "Pause sample" });
  const arrangement = page.getByRole("button", { name: "Drum arrangement" });
  const master = page.getByRole("button", { name: "Final master" });
  const slider = page.getByRole("slider", { name: "Sample position" });
  await play.focus();
  assert.ok(await play.evaluate((element) => element.matches(":focus-visible")));
  await play.press("Enter");
  await page.waitForFunction(() => {
    const audio = document.querySelector(".landing-player audio");
    return audio.currentSrc.includes("/revision?") && !audio.paused && audio.currentTime > 0.15;
  });
  await pause.click();
  await slider.fill("5");
  await page.waitForFunction(() => Math.abs(document.querySelector(".landing-player audio").currentTime - 5) < 0.1);
  await arrangement.click();
  assert.equal(await arrangement.getAttribute("aria-pressed"), "true");
  assert.equal(await slider.inputValue(), "5");

  await play.click();
  await page.waitForFunction(() => {
    const audio = document.querySelector(".landing-player audio");
    return audio.currentSrc.includes("/original?") && !audio.paused && audio.currentTime > 5;
  });
  const cue = await audio.evaluate((element) => element.currentTime);
  await master.click();
  await page.waitForFunction((previous) => {
    const audio = document.querySelector(".landing-player audio");
    return audio.currentSrc.includes("/revision?") && !audio.paused && audio.currentTime >= previous - 0.1;
  }, cue);
  assert.equal(await master.getAttribute("aria-pressed"), "true");
  await pause.click();
}

async function main() {
  const browser = await chromium.launch();
  try {
    for (const { width, height } of [{ width: 1366, height: 920 }, { width: 390, height: 844 }, { width: 320, height: 680 }]) {
      const mobile = width < 400;
      const context = await browser.newContext({
        viewport: { width, height },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: mobile ? "reduce" : "no-preference",
      });
      const page = await context.newPage();
      const errors = [];
      const failed = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) failed.push(response.status() + " " + response.url());
      });
      for (const { slug, label, title } of variants) {
        const response = await page.goto(conceptUrl(slug));
        assert.equal(response.status(), 200);
        await page.getByRole("heading", { name: title, level: 1 }).waitFor();
        assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
        const nav = page.getByRole("navigation", { name: "Homepage designs" });
        assert.equal(await nav.getByRole("link", { name: label }).getAttribute("aria-current"), "page");
        for (const variant of variants) {
          assert.equal(await nav.getByRole("link", { name: variant.label }).getAttribute("href"), new URL(conceptUrl(variant.slug)).pathname);
        }
        assert.equal(await page.getByRole("link", { name: "Sign in" }).getAttribute("href"), "/login");
        assert.equal(await page.getByRole("link", { name: "Try the demo workspace" }).getAttribute("href"), "/demo/workspace");
        assert.equal(await page.getByRole("link", { name: "Hear all four mixes" }).getAttribute("href"), "/demo/studio");
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if (slug === "after-hours" && mobile) {
          assert.equal(await page.locator(".hours-art").evaluate((art) => getComputedStyle(art).animationName), "none");
        }
        await page.locator(".landing-transport button:enabled").waitFor();
        if (snapshots) {
          await page.screenshot({ path: path.join(snapshots, slug + "-" + width + ".png"), fullPage: true });
        }
        if (width !== 320) await verifyPlayback(page);
        if (slug === "after-hours") {
          await page.evaluate(() => scrollTo(0, 0));
          await page.getByRole("link", { name: "Hear the difference" }).click();
          await page.waitForURL(/#listening-demo$/);
          await nav.getByRole("link", { name: "Control Room" }).click();
          await page.waitForURL(conceptUrl("control-room"));
        }
        if (slug === "press-sheet" && width === 1366) {
          await page.getByRole("link", { name: "Try the demo workspace" }).click();
          await page.getByRole("heading", { name: "Demo library" }).waitFor();
        }
        if (slug === "control-room" && width === 390) {
          await page.getByRole("link", { name: "Sign in" }).click();
          await page.getByRole("heading", { name: "Welcome back" }).waitFor();
        }
        console.log(label + " passed at " + width + "px");
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(failed, []);
      await context.close();
    }

    const page = await browser.newPage();
    await page.goto(new URL("/welcome", origin).href);
    await page.getByRole("heading", { name: "One link. Every mix." }).waitFor();
    assert.equal(await page.getByRole("navigation", { name: "Homepage designs" }).count(), 0);
    assert.equal((await page.goto(conceptUrl("unlisted"))).status(), 404);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
