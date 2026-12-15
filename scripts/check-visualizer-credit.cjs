// Exercise server-rendered loading, hydrated editing and missing-mix recovery.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright-core");

async function check(engine, base) {
  const browser = await engine.launch({ args: engine === chromium ? ["--mute-audio"] : [] });
  try {
    for (const [state, key, selector] of [
      ["loading", "demo", ".studio-loading"],
      ["editor", "demo", ".visualizer-studio"],
      ["recovery", "00000000-0000-4000-8000-000000000001", ".studio-state [role=alert]"],
    ]) {
      // Isolate the deliberately blocked script requests from the hydrated cases.
      const page = await browser.newPage({ reducedMotion: "reduce", serviceWorkers: "block" });
      page.setDefaultTimeout(10000);
      await page.route("**/*", route => {
        const request = route.request();
        if (new URL(request.url()).origin !== base || !["GET", "HEAD"].includes(request.method())) return route.abort();
        if (state === "loading" && request.resourceType() === "script") return route.abort();
        return route.continue();
      });
      await page.addInitScript(() => {
        window.playAttempts = 0;
        HTMLMediaElement.prototype.play = function () { window.playAttempts++; return Promise.reject(Error("Unexpected playback")); };
      });
      await page.goto(base + "/try/visualizer/" + key);
      await page.locator(selector).waitFor();
      const credit = page.locator("main > footer");
      assert.equal(await credit.count(), 1);
      assert.equal(await credit.innerText(), "Made for MIS325.");
      for (const [width, height] of [[1360, 920], [390, 844], [320, 568], [640, 320]]) {
        await page.setViewportSize({ width, height });
        const visible = await credit.evaluate(async element => {
          await document.fonts.ready;
          await new Promise(frame => requestAnimationFrame(() => requestAnimationFrame(frame)));
          const r = element.getBoundingClientRect();
          return document.documentElement.scrollWidth <= innerWidth + 1 &&
            r.top >= 0 && r.bottom <= innerHeight + 1 && r.bottom >= innerHeight - 40 &&
            element.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        assert(visible, engine.name() + " " + state + " at " + width + "×" + height);
        assert.equal(await page.evaluate(() => window.playAttempts), 0);
      }
      await page.close();
      console.log(engine.name(), state, "one visible credit on desktop, portrait, narrow phone and landscape");
    }
  } finally { await browser.close(); }
}

async function main() {
  const base = new URL(process.argv[2]);
  assert.equal(base.hostname, "127.0.0.1");
  const engine = process.argv[3] || "chromium";
  assert(["chromium", "webkit"].includes(engine));
  await check(engine === "webkit" ? webkit : chromium, base.origin);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
