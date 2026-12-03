const assert = require("node:assert/strict");
const { chromium, firefox, webkit, devices } = require("playwright-core");
const { upload } = require("./check-mix-approval.cjs");

const button = (root, name) => root.getByRole("button", { name, exact: true });

// A steady tone makes the difference between source level and playback gain measurable.
function tone(duration, amplitude) {
  const rate = 8000;
  const frames = rate * duration;
  const wav = Buffer.alloc(44 + 2 * frames);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(2 * rate, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(2 * frames, 40);
  for (let i = 0; i < frames; i++)
    wav.writeInt16LE(Math.round(amplitude * Math.sin(i * 2 * Math.PI * 220 / rate)), 44 + 2 * i);
  return wav;
}

async function observeOutput(page) {
  await page.evaluate(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      const result = connect.call(this, destination, ...args);
      if (destination === this.context.destination) {
        // Tap the actual output signal while leaving its normal speaker connection intact.
        const probe = this.context.createAnalyser();
        connect.call(this, probe);
        const samples = new Float32Array(probe.fftSize);
        window.comparisonOutputRms = () => {
          probe.getFloatTimeDomainData(samples);
          let energy = 0;
          for (const sample of samples) energy += sample * sample;
          return Math.sqrt(energy / samples.length);
        };
      }
      return result;
    };
    window.restoreComparisonProbe = () => { AudioNode.prototype.connect = connect; };
  });
}

async function readLevel(page) {
  const audio = page.locator("dialog[open] audio");
  const time = await audio.evaluate(el => el.currentTime);
  // Let the new recording and gain fill the analyser's time-domain window.
  const reading = await page.waitForFunction(start => {
    const el = document.querySelector("dialog[open] audio");
    if (el.paused || el.seeking || el.currentTime < start + .2) return false;
    const rms = window.comparisonOutputRms?.();
    return rms > .001 && rms;
  }, time, { timeout: 9000 });
  return reading.jsonValue();
}

function near(actual, expected, tolerance, message) {
  assert.ok(Math.abs(actual - expected) < tolerance, message + " (got " + actual + ", expected " + expected + ")");
}

async function checkMixCompare(page) {
  const original = await upload(page, tone(14, 2400), false);
  const revision = await upload(page, tone(20, 9600), true);
  assert.ok(original && revision && original !== revision);
  const reviewUrl = page.url();
  const reviewAudio = page.locator("audio").first();
  const draft = page.getByRole("textbox", { name: "Comment", exact: true });
  const open = button(page, "Compare mixes");
  const dialog = page.getByRole("dialog", { name: "Compare mixes", exact: true });
  const a = dialog.getByRole("button", { name: /^Listen to A\b/ });
  const b = dialog.getByRole("button", { name: /^Listen to B\b/ });
  const seek = dialog.getByRole("slider", { name: "Comparison position", exact: true });
  const match = dialog.getByRole("checkbox", { name: "Match levels", exact: true });
  const audition = dialog.locator("audio");
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const activate = control => touch ? control.tap() : control.click();
  await draft.fill("Keep the kick tail on this mix.");
  await page.getByLabel("Playback position", { exact: true }).fill("4");
  await button(page, "Play").click();
  await page.waitForFunction(() => document.querySelector("audio").currentTime >= 4.1);
  await observeOutput(page);
  try {
    await activate(open);
    await dialog.waitFor();
    const entry = await reviewAudio.evaluate(el => el.currentTime);
    assert.ok(await reviewAudio.evaluate(el => el.paused));
    near(Number(await seek.inputValue()), entry, .15, "Comparison should start at the review playhead");
    assert.equal(await a.getAttribute("aria-pressed"), "true");
    assert.equal(await match.isChecked(), false);
    for (const mixNumber of ["Mix 1", "Mix 2"]) assert.ok((await dialog.innerText()).includes(mixNumber));
    assert.equal(await audition.evaluate(el => el.paused), true);

    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    for (const [width, height, scheme] of [[1366, 850, "dark"], [320, 568, "light"], [568, 320, "light"]]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForFunction(mode => {
        const { modePreference, mode: active } = document.documentElement.dataset;
        return modePreference !== "system" || active === mode;
      }, scheme);
      const overflow = await dialog.evaluate(el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 1, "Comparison overflow at " + width);
      const violations = await dialog.evaluate(async el => (await window.axe.run(el)).violations.map(rule => ({
        id: rule.id, targets: rule.nodes.map(node => node.target),
      })));
      assert.deepEqual(violations, [], "Accessibility issues at " + width);
    }
    await seek.fill("3.2");
    await b.focus();
    await page.keyboard.press("Enter");
    assert.equal(await b.getAttribute("aria-pressed"), "true");
    near(Number(await seek.inputValue()), 3.2, .08, "Paused switch changed the cue");
    assert.equal(await audition.evaluate(el => el.paused), true);

    await activate(match);
    await dialog.locator('[data-match-state="ready"]').waitFor();
    await activate(button(dialog, "Play comparison"));
    const matchedQuiet = await readLevel(page);
    const outgoing = await audition.evaluate(el => ({ time: el.currentTime, src: el.currentSrc }));
    await activate(a);
    await page.waitForFunction(previous => {
      const el = document.querySelector("dialog[open] audio");
      return el.currentSrc && el.currentSrc !== previous && el.readyState >= 2 && !el.seeking && !el.paused;
    }, outgoing.src);
    near(await audition.evaluate(el => el.currentTime), outgoing.time, 1, "Playing switch lost the passage");
    const matchedLoud = await readLevel(page);
    near(matchedLoud / matchedQuiet, 1, .12, "Matched mixes should have equal output RMS");
    await activate(match);
    const rawLoud = await readLevel(page);
    near(rawLoud / matchedLoud, 4, .4, "Disabling matching should restore the louder recording's 4× amplitude");

    await seek.fill("16");
    await activate(b);
    await button(dialog, "Play comparison").waitFor();
    near(Number(await seek.inputValue()), 14, .08, "A shorter mix should stop at its own end");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await open.and(page.locator(":focus")).waitFor();
    assert.equal(page.url(), reviewUrl);
    assert.equal(await draft.inputValue(), "Keep the kick tail on this mix.");
    assert.equal(await reviewAudio.evaluate(el => el.paused), true);
    near(await reviewAudio.evaluate(el => el.currentTime), entry, .08, "Closing comparison moved the review playhead");
    return { matchedRatio: matchedLoud / matchedQuiet, originalRatio: rawLoud / matchedLoud };
  } finally {
    await page.evaluate(() => window.restoreComparisonProbe());
  }
}

async function main() {
  const origin = process.argv[2] || "http://127.0.0.1:3250";
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const context = await browser.newContext(engine === "webkit" ? devices["iPhone 13"] : {});
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("afterbounce.appearance.v1", JSON.stringify({ mode: "system" })));
    page.setDefaultTimeout(12000);
    const errors = [], backend = [];
    page.on("pageerror", err => errors.push(err.name));
    page.on("request", req => {
      const url = new URL(req.url());
      if (url.pathname.startsWith("/api/") || url.hostname.endsWith(".supabase.co")) backend.push(url.pathname);
    });
    await page.goto(new URL("/try", origin).href);
    const levels = await checkMixCompare(page);
    assert.deepEqual(backend, []);
    assert.deepEqual(errors, []);
    console.log("Passed guest A/B playback, draft preservation, responsive controls and measured levels", levels);
  } finally {
    await browser.close();
  }
}

module.exports = { checkMixCompare, tone };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
