const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, firefox, webkit, devices } = require("playwright-core");
const { audioDigest, upload } = require("./check-mix-approval.cjs");
const { addNote } = require("./check-guest-copy.cjs");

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
  const archive = await upload(page, tone(9, 1200), false);
  const originalBytes = tone(14, 2400);
  const original = await upload(page, originalBytes, true);
  await addNote(page, 3.2, "Check the snare pickup.", "Tess");
  await addNote(page, 14, "Check the tail at the very end.", "Kai");
  const revision = await upload(page, tone(20, 9600), true);
  await addNote(page, 6.4, "The revised kick sits here.", "Tess");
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
    assert.match(await a.innerText(), /Mix 3[\s\S]*1 note\b/);
    assert.match(await b.innerText(), /Mix 2[\s\S]*2 notes\b/);
    assert.equal(await audition.evaluate(el => el.paused), true);

    const latestTimeline = dialog.getByRole("region", { name: "Timeline comments on A · Mix 3", exact: true });
    const latestBrowse = button(latestTimeline, "Browse 1 note on A · Mix 3");
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    for (const [width, height, scheme] of [[1366, 850, "dark"], [320, 568, "light"], [568, 320, "light"]]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForFunction(mode => {
        const { modePreference, mode: active } = document.documentElement.dataset;
        return modePreference !== "system" || active === mode;
      }, scheme);
      await latestBrowse.waitFor();
      assert.ok(await latestBrowse.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "The mix label overflowed at " + width);
      const overflow = await dialog.evaluate(el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 1, "Comparison overflow at " + width);
      const violations = await dialog.evaluate(async el => (await window.axe.run(el)).violations.map(rule => ({
        id: rule.id, targets: rule.nodes.map(node => node.target),
      })));
      assert.deepEqual(violations, [], "Accessibility issues at " + width);
    }
    await activate(latestBrowse);
    await latestTimeline.getByRole("list", { name: "All notes on A · Mix 3" }).waitFor();
    await latestTimeline.getByRole("button", { name: /The revised kick sits here/ }).waitFor();
    assert.equal(await latestTimeline.getByText("Check the snare pickup.").count(), 0);
    await page.keyboard.press("Escape");
    await latestBrowse.and(page.locator(":focus")).waitFor();
    await seek.fill("3.2");
    await b.focus();
    await page.keyboard.press("Enter");
    assert.equal(await b.getAttribute("aria-pressed"), "true");
    near(Number(await seek.inputValue()), 3.2, .08, "Paused switch changed the cue");
    assert.equal(await audition.evaluate(el => el.paused), true);

    await latestTimeline.waitFor({ state: "hidden" });
    const timeline = dialog.getByRole("region", { name: "Timeline comments on B · Mix 2", exact: true });
    const browse = button(timeline, "Browse 2 notes on B · Mix 2");
    await timeline.getByRole("note", { name: "Comment at playhead" }).getByText("Check the snare pickup.").waitFor();
    const marker = await timeline.getByRole("button", { name: /Tess’s note at 0:03.20/ }).boundingBox();
    assert.ok(marker && marker.width >= 44 && marker.height >= 44, "A timeline marker lost its touch target");
    await activate(browse);
    await button(timeline, "Hide 2 notes on B · Mix 2").waitFor();
    await timeline.getByRole("list", { name: "All notes on B · Mix 2" }).waitFor();
    const pickup = timeline.getByRole("button", { name: /Check the snare pickup/ });
    await pickup.and(page.locator(":focus")).waitFor();
    assert.equal(await timeline.getByText("The revised kick sits here.").count(), 0);
    await page.keyboard.press("End");
    await timeline.getByRole("button", { name: /Check the tail/ }).and(page.locator(":focus")).press("Enter");
    near(Number(await seek.inputValue()), 14, .01, "Selecting an end note should park on the final frame");
    assert.equal(await audition.evaluate(el => el.paused), true);
    if (touch) await pickup.tap();
    else await pickup.press("Enter");
    await page.waitForFunction(() => {
      const el = document.querySelector("dialog[open] audio");
      return el?.readyState >= 2 && el.currentSrc && !el.paused && !el.seeking && el.currentTime >= 3.2 && el.currentTime < 4.2;
    });
    assert.equal(await audioDigest(audition), createHash("sha256").update(originalBytes).digest("hex"), "The note replayed on the wrong recording");
    await activate(button(dialog, "Pause comparison"));
    const choice = dialog.getByRole("combobox", { name: "Comparison mix B" });
    await choice.selectOption(archive);
    await b.filter({ hasText: "Mix 1" }).waitFor();
    assert.equal(await dialog.getByRole("region", { name: /^Timeline comments/ }).count(), 0, "The replacement mix inherited timeline notes");
    await choice.selectOption(original);
    await browse.waitFor();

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
    console.log("Passed guest A/B playback, original-mix timeline comments, draft preservation, responsive controls and measured levels", levels);
  } finally {
    await browser.close();
  }
}

module.exports = { checkMixCompare, tone };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
