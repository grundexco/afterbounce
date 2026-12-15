// Serve the production build on loopback in hosted mode, with no account cookies.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright-core");
const { join } = require("node:path");
const { createHash } = require("node:crypto");

async function check(browser, base, width, captures) {
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: phone, serviceWorkers: "block",
  });
  const errors = [];
  context.on("page", p => p.on("pageerror", e => errors.push(e.message)));
  await context.route("**/*", r => {
    const req = r.request();
    const url = new URL(req.url());
    if (url.origin !== base || !["GET", "HEAD"].includes(req.method()) || url.pathname.startsWith("/api/")) {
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
  const use = item => phone ? item.tap() : item.press("Enter");
  const button = text => p.getByRole("button", { name: text, exact: typeof text === "string" });
  const history = () => p.getByRole("group", { name: "Mix history" });
  const selected = () => p.getByRole("region", { name: "Selected note" });
  const note = "Let this phrase ring one more beat.";
  const snap = async label => {
    if (captures) await p.screenshot({ path: join(captures, name + "-" + label + ".png"), fullPage: true, scale: "css", animations: "disabled" });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label);
    await p.getByText("Made for MIS325.", { exact: true }).first().waitFor();
  };
  const parked = async (label, expectedStarts = 0) => {
    await history().locator('[aria-pressed="true"]').getByText(label, { exact: true }).waitFor();
    await p.waitForFunction(label => {
      const a = document.querySelector(".player audio");
      return a && a.readyState >= 1 && !a.seeking && a.paused &&
        Math.abs(a.currentTime - 3.71) < .012 && new URL(a.currentSrc).pathname === "/lab-audio/" + label.toLowerCase() + ".mp3";
    }, label);
    assert.equal(await p.evaluate(() => window.starts), expectedStarts);
  };
  try {
    await p.goto(base + "/");
    await snap("home");
    await use(p.getByRole("link", { name: "Compare two mixes" }));
    await p.waitForURL(base + "/demo/listen");
    await parked("Melody");
    await snap("listener");
    assert.equal(await history().getByRole("button").count(), 2);
    assert.equal(await p.getByRole("button", { name: /upload|settings|approve|add tracks|visualizer/i }).count(), 0);
    // Start on a keyboard or touch gesture, then switch while playing.
    // The swap must continue the same passage without restarting the song.
    const advance = async (file, at) => {
      await p.waitForFunction(({ file, at }) => {
        const a = document.querySelector(".player audio");
        return a && a.currentSrc.endsWith(file) && a.muted && !a.paused && !a.seeking && a.currentTime > at + .04;
      }, { file, at });
      const now = await p.locator(".player audio").evaluate(a => a.currentTime);
      assert(now < at + 1.5);
      return now;
    };
    await use(button("Play"));
    const first = await advance("melody.mp3", 3.71);
    await use(history().getByRole("button", { name: /Percussion/ }));
    await advance("percussion.mp3", first);
    await use(button("Pause"));
    await p.goto(base + "/demo/listen");
    const hashes = new Set();
    for (const label of ["Melody", "Percussion"]) {
      if (label === "Percussion") await use(history().getByRole("button", { name: /Percussion/ }));
      await parked(label);
      const file = await p.locator(".player audio").evaluate(a => a.currentSrc);
      const bytes = await (await p.request.get(file)).body();
      hashes.add(createHash("sha256").update(bytes).digest("hex"));
    }
    assert.equal(hashes.size, 2);
    await use(button(/^Pin note at/));
    await use(button("Play"));
    await advance("percussion.mp3", 3.71);
    await p.getByLabel("Your name").fill("Reviewer");
    await p.getByRole("textbox", { name: "Comment" }).fill(note);
    await use(button("Post note"));
    await selected().getByText(note, { exact: true }).waitFor();
    await parked("Percussion", 1);
    await snap("posted");
    const review = selected().getByRole("link", { name: /Review this note in the studio/ });
    const target = new URL(await review.getAttribute("href"), base);
    assert(target.searchParams.get("note"));
    await use(review);
    await p.waitForURL(target.href);
    for (const step of ["producer", "reload", "reopen"]) {
      if (step === "reload") await p.reload();
      if (step === "reopen") {
        await p.close();
        p = await context.newPage();
        await p.goto(target.href);
      }
      await parked("Percussion");
      await selected().getByText(note, { exact: true }).waitFor();
      assert.equal(await selected().locator("time").innerText(), "0:03.71");
      assert.equal(new URL(p.url()).searchParams.get("note"), target.searchParams.get("note"));
      assert.equal(await p.locator(".comment").filter({ hasText: note }).count(), 1);
      if (step === "producer") await snap("producer");
    }
    await use(history().getByRole("button", { name: /Melody/ }));
    await parked("Melody");
    assert.equal(await p.getByText(note, { exact: true }).count(), 0);
    // The original two samples remain separate, even in the same browser.
    const original = new URL("/demo/workspace", base);
    original.searchParams.set("track", target.searchParams.get("track"));
    original.searchParams.set("mix", "c834ff13-1bf0-426e-9649-b26bf40c7918");
    await p.goto(original.href);
    await history().getByRole("button", { name: /Drum arrangement/ }).waitFor();
    await history().getByRole("button", { name: /Final master/ }).waitFor();
    await p.locator(".comment").filter({ hasText: "Sample collaborator" }).waitFor();
    assert.equal(await p.getByText(note, { exact: true }).count(), 0);
    await p.goto(target.href);
    await selected().getByText(note, { exact: true }).waitFor();
    await parked("Percussion");
    assert.deepEqual(errors, []);
    console.log(name, "two mixes, Percussion 0:03.71, exact note, reload, new tab, Melody clean, no autoplay or server writes");
  } catch (e) {
    if (captures) await p.screenshot({ path: join(captures, name + "-failure.png"), fullPage: true });
    console.error(name, errors, await p.evaluate(() => [location.pathname, document.body.innerText.slice(0,230), document.querySelector(".player audio")?.currentTime]));
    throw e;
  } finally { await context.close(); }
}

(async () => {
  const url = new URL(process.argv[2]);
  assert.equal(url.hostname, "127.0.0.1");
  const engine = process.argv[3] === "webkit" ? webkit : chromium;
  const browser = await engine.launch({ args: engine === chromium ? ["--disable-audio-output", "--mute-audio"] : [] });
  try {
    for (const width of [1360, 390, 320]) await check(browser, url.origin, width, process.argv[4]);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
