// Production build or public demo only. No credential handling or server writes.
const { chromium, webkit, firefox } = require("playwright-core");
const assert = require("node:assert/strict");
async function run(base, engine) {
  const browser = await { chromium, webkit, firefox }[engine].launch();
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
      const search = label("Search projects or tracks");
      const activity = p.getByRole("dialog", { name: "Activity" });
      const covers = p.locator(".project-covers button");
      const storage = p
        .locator(".track-index summary")
        .filter({ hasText: "Storage" });
      await btn("Back to projects").click();
      await covers.first().waitFor();
      assert.equal(
        await p.getByRole("navigation", { name: "Workspace" }).count(),
        0,
      );
      assert.equal(await btn("Library").count(), 0);
      assert.equal(
        await btn("All tracks").getAttribute("aria-expanded"),
        "false",
      );
      assert.equal(await btn("Manage tracks").count(), 0);
      await btn("All tracks").press("Enter");
      await btn("Manage tracks").waitFor();
      assert(
        await btn("All tracks").evaluate((b) => b === document.activeElement),
      );
      assert(await covers.first().isVisible());
      await btn("All tracks").click();
      await search.fill("side street");
      const row = p.locator(".track-index .studio-line").first();
      await row.getByText("Side Street", { exact: true }).waitFor();
      assert.equal(await row.locator("input").count(), 0);
      await btn("Manage tracks").click();
      await storage.click();
      await p.getByText(/versions · Demo library/).waitFor();
      assert.equal(await label("Bulk action").count(), 0);
      await row.locator("input").check();
      await label("Bulk action").selectOption("collection");
      await label("Add to collection").fill("EP");
      await btn("Apply").click();
      await label("Collection").selectOption("EP");
      await row.locator("input").check();
      await label("Bulk action").selectOption("archive");
      await btn("Apply").click();
      await btn("Undo").click();
      await btn("Done").click();
      await row.locator("button").click();
      await btn("Compare A/B").click();
      await btn("Play comparison").click();
      await btn("Pause comparison").waitFor();
      await p.locator(".audition-sides button").last().click();
      await label("Match levels").check();
      await p.locator('[data-match-state="ready"]').waitFor();
      await btn("Close dialog").click();
      await p
        .locator(".mix-extras summary")
        .filter({ hasText: "Loop & zoom" })
        .click();
      await label("Waveform zoom").selectOption("2");
      await btn("Select region").click();
      await btn("Loop region").click();
      await btn("Pause").waitFor();
      await btn("Activity").click();
      await activity.waitFor();
      assert(
        await p.locator(".record-room > audio").evaluate((a) => !a.paused),
      );
      await p.keyboard.press("Escape");
      await activity.waitFor({ state: "hidden" });
      await btn("Pause").waitFor();
      await btn("Back to projects").click();
      await p.locator(".project-covers button").last().click();
      await btn("Pause").waitFor();
      await btn("Open playing track Side Street").click();
      await btn("Stop looping").click();
      await btn("Pause").click();
      await p.getByRole("button", { name: /^Region / }).click();
      await label("Leave a comment").fill("Listen for the kick");
      await btn("Activity").click();
      await activity.getByRole("button", { name: "Close dialog" }).click();
      assert.equal(
        await p.locator(".message-field textarea").inputValue(),
        "Listen for the kick",
      );
      await btn("Post comment").click();
      await p
        .getByText(/Until .*Listen for the kick/)
        .first()
        .waitFor();
      await btn("Open as producer →").first().click();
      await btn("Make revision task").first().click();
      await btn("Activity").click();
      await activity.getByRole("button", { name: "Revision tasks" }).click();
      await activity
        .getByText(/Until .*Listen for the kick/)
        .first()
        .click();
      await activity.waitFor({ state: "hidden" });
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
      // One FileList, three uploads. Accept one proposed revision and
      // deliberately keep the next as a separate recording.
      if (width === 375) {
        const { demoWav } = await import("../lib/demo-audio.js");
        const prompts = [];
        p.on("dialog", (dialog) => {
          prompts.push(dialog.message());
          return prompts.length === 1 ? dialog.accept() : dialog.dismiss();
        });
        await btn("+ Add tracks").click();
        await p.locator('input[type="file"][name="file"]').setInputFiles(
          ["Moon_Glow.wav", "Moon_Glow_v2.wav", "Moon_Glow_v3.wav"].map(
            (name, i) => ({
              name,
              mimeType: "audio/wav",
              buffer: demoWav(i > 0),
            }),
          ),
        );
        await p.locator(".preview-ready").waitFor();
        assert.equal(prompts.length, 2);
        assert.match(prompts[0], /Add v2 to Moon Glow/);
        assert.match(prompts[1], /Add v3 to Moon Glow/);
        await btn("Back to projects").click();
        await btn("All tracks").click();
        await btn("Manage tracks").click();
        await storage.click();
        await p.getByText(/added this visit/).waitFor();
        await search.fill("moon glow");
        const results = p.locator(".studio-line");
        assert.equal(await results.count(), 2);
        await results.first().locator("input").check();
        await search.fill("moon glow v3");
        assert.equal(await results.count(), 1);
        assert.equal(await results.locator("input").isChecked(), false);
        await search.fill("moon glow");
        await p.getByText("Moon Glow", { exact: true }).first().click();
        await p
          .getByRole("group", { name: "Mix history" })
          .getByText("v2", { exact: true })
          .waitFor();
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(writes, []);
      await p.close();
      console.log(
        engine,
        width,
        "Projects, search, bulk actions, A/B, playback continuity, activity, region tasks, visualizer and guest reset passed",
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
