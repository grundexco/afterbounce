// Run through the same public demo used by the idea index. All review data is scoped to this fresh browser.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const origin = process.argv[2] || "http://127.0.0.1:3267";
async function check() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 320, height: 680 }, reducedMotion: "reduce" });
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(origin + "/lab?idea=1");
    await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    await button("Play artwork preview").click();
    await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.2);
    await button("Next idea").click();
    assert.equal(await page.locator("audio").evaluate((el) => el.paused), false);
    await button("Pause preview").click();
    await button("Keep").click();
    await page.getByLabel("Your note", { exact: true }).fill("Revisit the ink treatment");
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#lab-note")?.value.includes("Revisit"));
    let releaseArt;
    const delayedArt = new Promise((resolve) => {
      releaseArt = resolve;
    });
    await page.route("**/lab-art/paint.webp", async (route) => {
      await delayedArt;
      await route.continue();
    });
    await button("Browse all 84").click();
    const catalog = page.locator(".lb-catalog");
    const painting = catalog.locator('.lb-items a[href*="idea=65"] canvas');
    try {
      await painting.waitFor({ state: "attached", timeout: 3000 });
      assert.equal(await painting.getAttribute("data-loading"), "true");
      assert.equal(
        await painting.evaluate((c) => c.getContext("2d").getImageData(1, 1, 1, 1).data[3]),
        0,
      );
    } finally {
      releaseArt();
    }
    await catalog
      .locator('.lb-items a[href*="idea=65"] canvas:not([data-loading])')
      .waitFor({ state: "attached" });
    assert.equal(await catalog.locator(".lb-items a").count(), 84);
    assert.equal(await catalog.locator('.lb-items a[href*="idea=45"] canvas').count(), 1);
    await catalog.getByRole("button", { name: "Keep", exact: true }).click();
    assert.equal(await catalog.locator(".lb-items a").count(), 1);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      catalog.getByRole("button", { name: /Export review/ }).click(),
    ]);
    assert.match(await fs.readFile(await download.path(), "utf8"), /idea=2.*Revisit/);
    await page.keyboard.press("Escape");
    await catalog.waitFor({ state: "hidden" });
    await button("Previous idea").press("ArrowLeft");
    for (let i = 1; i <= 84; i++) {
      if (i !== 1) await button("Next idea").click();
      if (i === 39) {
        const light = button(/^Move the record light/);
        await light.focus();
        await page.keyboard.press("ArrowRight");
        await page.getByText("Light position · 56% / 46%", { exact: true }).waitFor();
      }
      await page
        .waitForFunction(
          (n) => document.querySelector(".lb-nav b")?.textContent.startsWith(String(n).padStart(2, "0")),
          i,
          { timeout: 5000 },
        )
        .catch(async (error) => {
          throw new Error(
            "Expected study " + i + ", saw " + (await page.locator(".lb-nav b").textContent()),
            { cause: error },
          );
        });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const result = await page.evaluate(() => {
        const panel = document.querySelector(".lb-scroll"),
          canvas = document.querySelector(".lb-art canvas");
        return {
          overflow: panel.scrollWidth - panel.clientWidth,
          controls: document.querySelectorAll(".lb-tools :is(button,input)").length,
          visible: canvas.clientWidth > 0 && canvas.clientHeight > 0,
        };
      });
      assert.ok(
        result.visible && result.controls > 0 && result.overflow <= 1,
        "Study " + i + " " + JSON.stringify(result),
      );
      if (i === 20) {
        const cut = page.locator(".lb-cut span").first();
        await button("Kick").click();
        assert.match(await cut.textContent(), /5\.39 s/);
        await button("Snare").press("Space");
        assert.match(await cut.textContent(), /5\.15 s/);
        await button("Move cut 1 later").click();
        assert.match(await cut.textContent(), /5\.25 s/);
        assert.equal(await button("Free").getAttribute("aria-pressed"), "true");
        await button("Both").click();
        await button("Hear cut 1").click();
        await page.waitForFunction(() => {
          const audio = document.querySelector("audio");
          return !audio.paused && audio.currentTime > 5.15;
        });
        await button("Pause preview").click();
      }
      if (i === 23) {
        await button(/^Visual style/).click();
        assert.ok(
          await page
            .locator(".wf-options button")
            .evaluateAll(
              (nodes) =>
                nodes.length === 14 && nodes.every((el) => el.scrollHeight <= el.clientHeight + 1),
            ),
        );
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
        await button(/^Visual style Pocket/).waitFor();
      }
    }
    await button("Keep").click();
    await page.goBack();
    await page.getByRole("heading", { name: "Flash memory" }).waitFor();
    await button("Play artwork preview").click();
    await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.2);
    await button("Next idea").click();
    assert.equal(await page.locator("audio").evaluate((el) => el.paused), false);
    assert.equal(await button("Keep").getAttribute("aria-pressed"), "true");
    await button("Pause preview").click();
    await page.setViewportSize({ width: 568, height: 320 });
    const voteBounds = await page.locator(".lb-vote").boundingBox();
    assert.ok(voteBounds.y + voteBounds.height <= 321, "Landscape review bar must fit");
    // A slow public response used to leave silence in the middle of an edit.
    // Both mixes must be local before playback, including after a failed load.
    await page.goto(origin + "/lab?idea=31");
    await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    await page.route("**/demo/audio/original*", (route) => route.abort(), { times: 1 });
    await button("Preview cut").click();
    await page.getByText(/mixes couldn’t load/).waitFor();
    await button("Preview cut").click();
    await page.waitForFunction(() => {
      const audio = document.querySelector("audio");
      return audio.currentSrc.startsWith("blob:") && !audio.paused && audio.currentTime > 4;
    });
    await page.waitForFunction(() =>
      document.querySelector(".lb-track span").textContent.includes("Final master"),
    );
    await button("Stop preview").click();
    await page.goto(origin + "/lab?idea=9");
    await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    await page.locator("#lab-note").fill("First impression");
    await button("Keep").click();
    await page.goto(origin + "/lab?set=remix");
    await page.getByRole("heading", { name: "Type inside a CRT" }).waitFor();
    assert.equal(await page.getByLabel("Audio response", { exact: true }).inputValue(), "85");
    await page.getByText("Original feedback", { exact: true }).click();
    await page.locator(".lb-prior").getByText("First impression").waitFor();
    assert.equal(await page.getByLabel("Round 2 feedback").inputValue(), "");
    assert.equal(await button("Keep").getAttribute("aria-pressed"), "false");
    await page.getByText("0 / 20 reviewed").waitFor();
    await page.getByLabel("Round 2 feedback").fill("Tighter hits");
    await button("Maybe").click();
    await page.reload();
    await page.getByText("1 / 20 reviewed").waitFor();
    assert.equal(await page.locator("#lab-note").inputValue(), "Tighter hits");
    assert.equal(await button("Maybe").getAttribute("aria-pressed"), "true");
    const [round] = await Promise.all([
      page.waitForEvent("download"),
      button("Export round 2 ↓").click(),
    ]);
    assert.equal(round.suggestedFilename(), "Afterbounce revision review.md");
    const second = await fs.readFile(await round.path(), "utf8");
    assert.match(second, /idea=9&set=remix — Tighter hits/);
    assert.doesNotMatch(second, /First impression|Revisit/);
    assert.equal(await button("Previous idea").isDisabled(), true);
    await button("Play artwork preview").click();
    await page.waitForFunction(() => document.querySelector("audio")?.currentTime > 0.15);
    await button("Next idea").click();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("heading", { name: "Pocket-size 3D scene" }).waitFor();
    assert.match(page.url(), /idea=14&set=remix/);
    assert.equal(await page.locator("audio").evaluate((a) => a.paused), false);
    await page.goBack();
    await page.getByRole("heading", { name: "Two-ink print" }).waitFor();
    assert.equal(await page.locator("#lab-note").inputValue(), "");
    await button("Browse all 84").click();
    await button("Round 3 · 19 looks").click();
    await page.waitForURL("**/lab?idea=9&set=round3");
    await page.getByText("0 / 19 reviewed").waitFor();
    await page.locator(".lb-prior summary").click();
    await page.locator(".lb-prior").getByText("Tighter hits").waitFor();
    const thirdNote = page.getByLabel("Round 3 feedback");
    assert.equal(await thirdNote.inputValue(), "");
    await thirdNote.fill("Third impression");
    await button("Keep").click();
    await page.reload();
    await page.getByText("1 / 19 reviewed").waitFor();
    assert.equal(await thirdNote.inputValue(), "Third impression");
    const [thirdFile] = await Promise.all([
      page.waitForEvent("download"),
      button("Export round 3 ↓").click(),
    ]);
    assert.equal(thirdFile.suggestedFilename(), "Afterbounce round 3 review.md");
    const third = await fs.readFile(await thirdFile.path(), "utf8");
    assert.match(third, /idea=9&set=round3 — Third impression/);
    assert.doesNotMatch(third, /First impression|Tighter hits|Revisit/);
    await button("Browse all 84").click();
    await button("Round 2 · 20 looks").click();
    await page.getByText("1 / 20 reviewed").waitFor();
    assert.equal(await page.getByLabel("Round 2 feedback").inputValue(), "Tighter hits");
    await page.goBack();
    await page.getByText("1 / 19 reviewed").waitFor();
    assert.equal(await thirdNote.inputValue(), "Third impression");
    await page.goto(origin + "/lab?idea=78&set=round3");
    await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    await page.keyboard.press("ArrowRight");
    await page.waitForURL("**/lab?idea=80&set=round3");
    await page.goto(origin + "/lab?idea=81&set=round3");
    await page.getByRole("heading", { name: "Violet plaza" }).waitFor();
    assert.equal(await button("Next idea").isDisabled(), true);
    await button("Browse all 84").click();
    await page.locator('.lb-items a[href$="idea=2"]').click();
    await page.waitForFunction(() => document.querySelector("#lab-note")?.value.includes("Revisit"));
    await button("Next idea").click();
    await page.waitForURL("**/lab?idea=3");
    await page.goto(origin + "/lab?idea=9");
    await page.waitForFunction(() => document.querySelector("#lab-note")?.value === "First impression");
    assert.equal(await button("Keep").getAttribute("aria-pressed"), "true");
    assert.deepEqual(errors, []);
    console.log(
      "84 studies, narrow layout, custom picker, audio, three review rounds, exports and history passed",
    );
  } finally {
    await browser.close();
  }
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
