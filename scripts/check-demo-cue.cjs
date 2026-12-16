// Serve the production build on loopback in hosted mode, with no account cookies.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright-core");
const { join } = require("node:path");
const { createHash } = require("node:crypto");

async function check(browser, base, width, captures) {
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height: phone ? 844 : 900 },
    isMobile: phone,
    hasTouch: phone,
    serviceWorkers: "block",
  });
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  await context.route("**/*", (r) => {
    const req = r.request();
    const url = new URL(req.url());
    if (
      url.origin !== base ||
      !["GET", "HEAD"].includes(req.method()) ||
      url.pathname.startsWith("/api/")
    ) {
      errors.push(req.method() + " " + url.pathname);
      return r.abort();
    }
    return r.continue();
  });
  await context.addInitScript(() => {
    window.starts = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      this.muted = true;
      window.starts++;
      return play.apply(this, args);
    };
  });
  context.setDefaultTimeout(7000);
  const name = browser.browserType().name() + "-" + width;
  let p = await context.newPage();
  const use = (item) => (phone ? item.tap() : item.press("Enter"));
  const button = (text) =>
    p.getByRole("button", { name: text, exact: typeof text === "string" });
  const history = () => p.getByRole("group", { name: "Mix history" });
  const selected = () => p.getByRole("article", { name: "Selected comment" });
  const note = "Let this phrase ring one more beat.";
  const snap = async (label) => {
    if (captures)
      await p.screenshot({
        path: join(captures, name + "-" + label + ".png"),
        fullPage: true,
        scale: "css",
        animations: "disabled",
      });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      label,
    );
    await p.getByText("Made for MIS325.", { exact: true }).first().waitFor();
  };
  const parked = async (label, expectedStarts = 0) => {
    await history()
      .locator('[aria-pressed="true"]')
      .getByText(new RegExp(label, "i"))
      .waitFor();
    await p.waitForFunction((label) => {
      const a = document.querySelector(".record-room > audio");
      return (
        a &&
        a.readyState >= 1 &&
        !a.seeking &&
        a.paused &&
        Math.abs(a.currentTime - 3.71) < 0.012 &&
        new URL(a.currentSrc).pathname ===
          "/opening/lab-audio/" + label.toLowerCase() + ".mp3"
      );
    }, label);
    assert.equal(await p.evaluate(() => window.starts), expectedStarts);
  };
  async function openSample() {
    await p.getByRole("heading", {name:"Projects",exact:true}).waitFor();
    await use(button(/After Hours/));
    await use(button(/^Side Street/));
  }
  try {
    await p.goto(base + "/");
    // Scrub immediately after a source swap. Check the media after decoding,
    // as a slider alone can look correct while WebKit resets audio to zero.
    await use(button("Bass & percussion"));
    await p.getByRole("slider", { name: "Sample position" }).fill("6.25");
    const atCue = (selector) => p.waitForFunction((selector) => {
      const a = document.querySelector(selector);
      return a?.readyState >= 3 && a.paused && !a.seeking &&
        Math.abs(a.currentTime - 6.25) < 0.04 &&
        new URL(a.currentSrc).pathname.endsWith("/percussion.mp3");
    }, selector);
    await atCue(".landing-player audio");
    await use(p.getByRole("link", { name: "Try the demo" }));
    await openSample();
    await atCue(".record-room > audio");
    assert.equal(await p.evaluate(() => window.starts), 0);
    await p.goto(base + "/");
    await snap("home");
    await use(p.getByRole("link", { name: "Try the demo" }));
    await p.waitForURL(base + "/demo/listen");
    await openSample();
    await parked("Melody");
    await snap("listener");
    // Profile dialogs are nested in different parts of the comment thread.
    await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    for (const person of [".response-thread > .session-name", ".reply-meta .session-name"]) {
      await use(p.locator(person).first());
      const profile = p.locator("dialog.session-card[open]");
      await profile.waitFor();
      for (const mode of ["dark", "light"]) {
        await p.evaluate(mode => { document.documentElement.dataset.mode = mode; }, mode);
        const contrast = await profile.evaluate(async card => {
          const { violations } = await window.axe.run(card, { runOnly: ["color-contrast"] });
          return violations.flatMap(rule => rule.nodes.map(node => node.target));
        });
        assert.deepEqual(contrast, [], mode + " profile has low-contrast text");
      }
      await use(button("Close profile"));
      await profile.waitFor({ state: "hidden" });
    }
    assert.equal(await history().getByRole("button").count(), 4);
    await button("Make a visualizer").waitFor();
    await button("+ Add tracks").waitFor();
    // Start on a keyboard or touch gesture, then switch while playing.
    // The swap must continue the same passage without restarting the song.
    const advance = async (file, at) => {
      await p.waitForFunction(
        ({ file, at }) => {
          const a = document.querySelector(".record-room > audio");
          return (
            a &&
            new URL(a.currentSrc).pathname.endsWith(file) &&
            a.muted &&
            !a.paused &&
            !a.seeking &&
            a.currentTime > at + 0.04
          );
        },
        { file, at },
      );
      const now = await p
        .locator(".record-room > audio")
        .evaluate((a) => a.currentTime);
      assert(now < at + 1.5);
      return now;
    };
    await use(button("Play"));
    const first = await advance("melody.mp3", 3.71);
    await use(history().getByRole("button", { name: /percussion/i }));
    await advance("percussion.mp3", first);
    await use(button("Pause"));
    await p.goto(base + "/demo/listen");
    await openSample();
    const hashes = new Set();
    for (const label of ["Melody", "Percussion"]) {
      if (label === "Percussion")
        await use(history().getByRole("button", { name: /percussion/i }));
      await parked(label);
      const file = await p
        .locator(".record-room > audio")
        .evaluate((a) => a.currentSrc);
      const bytes = await (await p.request.get(file)).body();
      hashes.add(createHash("sha256").update(bytes).digest("hex"));
    }
    for (const [label, file] of [
      ["Drum arrangement", "original"],
      ["Final master", "revision"],
    ]) {
      await use(history().getByRole("button", { name: new RegExp(label) }));
      await p.waitForFunction((file) => {
        const el = document.querySelector(".record-room > audio");
        return (
          el.readyState >= 2 &&
          el.paused &&
          !el.seeking &&
          el.currentSrc.includes("/audio/" + file + "?") &&
          Math.abs(el.currentTime - 3.71) < 0.025
        );
      }, file);
      const bytes = await (
        await p.request.get(await p.locator(".record-room > audio").evaluate(a => a.currentSrc))
      ).body();
      hashes.add(createHash("sha256").update(bytes).digest("hex"));
    }
    assert.equal(hashes.size, 4);
    await use(history().getByRole("button", { name: /percussion/i }));
    await parked("Percussion");
    const makeActive = button("Make active");
    assert.ok(await makeActive.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 12 && el.offsetWidth > 60));
    await use(button(/^At 0:03.71/));
    await use(button("Play"));
    await advance("percussion.mp3", 3.71);
    await p.getByLabel("Your name").fill("Reviewer");
    await p.getByRole("textbox", { name: "Leave a comment" }).fill(note);
    await use(button("Post comment"));
    await selected().getByText(note, { exact: true }).waitFor();
    await parked("Percussion", 1);
    await snap("posted");
    await use(selected().getByRole("button", { name: /Open as producer/ }));
    await p.getByText(/Producer view/).waitFor();
    await parked("Percussion", 1);
    assert.equal(await selected().locator("time").innerText(), "0:03.71");
    await snap("producer");
    // A response belongs to this cue even when the listener and producer
    // take turns. Sending it must not create another marker or change mixes.
    await use(selected().getByRole("button", { name: "Reply", exact: true }));
    await p.getByRole("textbox", { name: "Reply to Reviewer" }).fill("I left it ringing.");
    await use(button("Post reply"));
    await selected().getByText("I left it ringing.").waitFor();
    await use(button("Back to listener"));
    const answer = selected().locator(".reply-row").filter({ hasText: "I left it ringing." });
    await use(answer.getByRole("button", { name: "Reply", exact: true }));
    await p.getByRole("textbox", { name: "Reply to Michelangelo" }).fill("That’s the one.");
    await use(button("Post reply"));
    await selected().getByText("That’s the one.").waitFor();
    assert.equal(await selected().locator(".reply-row").count(), 2);
    assert.equal(await selected().locator(".moment").count(), 1);
    await use(selected().getByRole("button", { name: /Open as producer/ }));
    await parked("Percussion", 1);
    await snap("conversation");
    await use(history().getByRole("button", { name: /Melody/ }));
    await parked("Melody", 1);
    assert.equal(await p.getByText(note, { exact: true }).count(), 0);
    await use(button("Whole track"));
    await p
      .getByRole("textbox", { name: "Leave a comment" })
      .fill("The entire melody works");
    await use(button("Post comment"));
    await selected().getByText("Whole track").waitFor();
    await use(history().getByRole("button", { name: /percussion/i }));
    const posted = p.getByRole("article").filter({ hasText: note });
    await use(posted.getByRole("button", { name: "0:03.71" }));
    await parked("Percussion", 1);
    await use(button("Mark resolved"));
    await button("Reopen comment").waitFor();
    await p.reload();
    await openSample();
    await parked("Melody");
    assert.equal(await p.getByText("The entire melody works").count(), 0);
    await use(history().getByRole("button", { name: /percussion/i }));
    await parked("Percussion");
    assert.equal(await p.getByText(note, { exact: true }).count(), 0);
    // The original two samples remain separate, even in the same browser.
    const original = new URL("/demo/workspace", base);
    original.searchParams.set("track", "c834ff13-1bf0-426e-9649-b26bf40c7917");
    original.searchParams.set("mix", "c834ff13-1bf0-426e-9649-b26bf40c7918");
    await p.goto(original.href);
    await history()
      .getByRole("button", { name: /Drum arrangement/ })
      .waitFor();
    await history()
      .getByRole("button", { name: /Final master/ })
      .waitFor();
    await p
      .locator(".comment")
      .filter({ hasText: "Sample collaborator" })
      .waitFor();
    assert.equal(await p.getByText(note, { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      name,
      "four mixes, Percussion 0:03.71, producer replay and reply exchange, whole-track comment, reload reset, separate original demo, no autoplay or server writes",
    );
  } catch (e) {
    if (captures)
      await p.screenshot({
        path: join(captures, name + "-failure.png"),
        fullPage: true,
      });
    console.error(
      name,
      errors,
      await p.evaluate(() => [
        location.pathname,
        document.body.innerText.slice(0, 230),
        document.querySelector(".record-room > audio")?.currentTime,
      ]),
    );
    throw e;
  } finally {
    await context.close();
  }
}

(async () => {
  const url = new URL(process.argv[2]);
  assert.equal(url.hostname, "127.0.0.1");
  const engine = process.argv[3] === "webkit" ? webkit : chromium;
  const browser = await engine.launch({
    args: engine === chromium ? ["--disable-audio-output", "--mute-audio"] : [],
  });
  try {
    for (const width of [1360, 390, 320])
      await check(browser, url.origin, width, process.argv[4]);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
