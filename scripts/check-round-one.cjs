// Production build or public demo only. No credential handling or server writes.
const { chromium, webkit } = require("playwright-core");
const assert = require("node:assert/strict");
async function run(base, engine) {
  const browser = await { chromium, webkit }[engine].launch();
  try {
    for (const width of [1280, 375]) {
      const p = await browser.newPage({
        viewport: { width, height: 860 },
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(12000);
      const errors = [],
        writes = [];
      p.on("pageerror", (e) => errors.push(e.name));
      await p.route("**/api/**", (r) => {
        writes.push(r.request().method());
        return r.abort();
      });
      const btn = (name) => p.getByRole("button", { name, exact: true });
      const label = (name) => p.getByLabel(name, { exact: true });
      await p.goto(base + "/demo/listen?feedback=1");
      await btn("Library").click();
      await label("Search library").fill("side street");
      const row = p.locator(".studio-line").first();
      await row.locator("input").check();
      await label("Bulk action").selectOption("collection");
      await label("Add to collection").fill("EP");
      await btn("Apply").click();
      await label("Collection").selectOption("EP");
      await row.locator("input").check();
      await label("Bulk action").selectOption("archive");
      await btn("Apply").click();
      await btn("Undo").click();
      await row.locator("button").click();
      await btn("Compare A/B").click();
      await btn("Play comparison").click();
      await btn("Pause comparison").waitFor();
      await p.locator(".audition-sides button").last().click();
      await label("Match levels").check();
      await p.locator('[data-match-state="ready"]').waitFor();
      await btn("Close dialog").click();
      await label("Waveform zoom").selectOption("2");
      await btn("Select region").click();
      await btn("Loop region").click();
      await btn("Pause").waitFor();
      await btn("Projects").click();
      await p.locator(".project-covers button").last().click();
      await btn("Pause").waitFor();
      await btn("Open playing track Side Street").click();
      await btn("Stop looping").click();
      await btn("Pause").click();
      await p.getByRole("button", { name: /^Region / }).click();
      await label("Leave a comment").fill("Listen for the kick");
      await btn("Post comment").click();
      await p
        .getByText(/Until .*Listen for the kick/)
        .first()
        .waitFor();
      await btn("Open as producer →").first().click();
      await btn("Make revision task").first().click();
      await btn("Activity").click();
      await btn("Revision tasks").click();
      await p
        .getByText(/Until .*Listen for the kick/)
        .first()
        .click();
      await btn("Make a visualizer").click();
      await label("Social format").selectOption("5");
      await label("Art direction").selectOption("3");
      const canvas = p.locator(".film-stage canvas");
      assert(await canvas.evaluate((c) => c.width === c.height));
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await btn("Project").click();
      await p.reload();
      await btn("Make a visualizer").waitFor();
      assert.equal(await p.getByText(/Listen for the kick/).count(), 0);
      assert.deepEqual(errors, []);
      assert.deepEqual(writes, []);
      await p.close();
      console.log(
        engine,
        width,
        "library, A/B, playback continuity, region tasks, visualizer and guest reset passed",
      );
    }
  } finally {
    await browser.close();
  }
}
run(process.argv[2], process.argv[3] || "chromium").catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
