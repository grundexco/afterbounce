// Run against the disposable producer workspace used by the listening-room checks.
const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { chromium, firefox, webkit } = require("playwright-core");
const { upload } = require("./check-mix-approval.cjs");

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

async function verifyAudio(listener, mix, time, expectedDigest) {
  await listener.waitForFunction(({ mix, time }) => {
    const el = document.querySelector("audio");
    return el?.readyState >= 1 && el.paused && Math.abs(el.currentTime - time) < .06 &&
      new URL(el.currentSrc).pathname.endsWith("/" + mix);
  }, { mix, time });
  const actual = await listener.locator("audio").evaluate(async el => {
    const bytes = await (await fetch(el.currentSrc)).arrayBuffer();
    const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(sum, byte => byte.toString(16).padStart(2, "0")).join("");
  });
  assert.equal(actual, expectedDigest, "The recording must match the supplied audio");
}

async function checkTrackSharing(owner, listener, origin) {
  const source = await owner.request.get(new URL("/demo/audio/original", origin).href);
  const revision = await owner.request.get(new URL("/demo/audio/revision", origin).href);
  assert.ok(source.ok() && revision.ok());
  const firstBytes = await source.body(), secondBytes = await revision.body();
  const firstDigest = digest(firstBytes), secondDigest = digest(secondBytes);
  assert.notEqual(firstDigest, secondDigest);
  const first = await upload(owner, firstBytes, false);
  const track = new URL(owner.url()).searchParams.get("track");
  const trackUrl = new URL("/api/tracks/" + track, origin).href;
  const read = async () => (await owner.request.get(trackUrl)).json();
  const comment = "Check the drum pickup on this recording.";
  await owner.getByLabel("Playback position", { exact: true }).fill("2");
  await button(owner, "Note at 0:02").click();
  await owner.getByRole("textbox", { name: "Your name" }).fill("Studio QA");
  await owner.getByRole("textbox", { name: "Comment" }).fill(comment);
  await button(owner, "Post note").click();
  await owner.locator(".comment").filter({ hasText: comment }).waitFor();
  await owner.getByLabel("Playback position", { exact: true }).fill("5.2");

  const openShare = button(owner, "Share track");
  await openShare.click();
  const dialog = owner.getByRole("dialog", { name: "Share track" });
  const access = dialog.getByLabel("Track link access");
  const accessStatus = dialog.locator("#share-current-access");
  const role = dialog.getByLabel("Listener role");
  const download = dialog.getByLabel("Allow file downloads");
  const open = dialog.getByRole("link", { name: "Open track" });
  const enable = button(dialog, "Create listening link");
  const changePermission = async action => {
    const saved = owner.waitForResponse(r => r.url() === trackUrl && r.request().method() === "PATCH");
    await action();
    assert.ok((await saved).ok());
  };
  const revoke = async () => {
    await access.selectOption("restricted");
    assert.equal(await accessStatus.innerText(), "Link is active");
    await dialog.getByText(/The link stays active until/).waitFor();
    await button(dialog, "Turn off track link").click();
    await dialog.getByText("This track has no listening link.").waitFor();
    assert.equal(await accessStatus.innerText(), "Restricted");
  };
  async function copyLink() {
    await owner.evaluate(() => Object.defineProperty(navigator, "clipboard", {
      configurable: true, value: { writeText: async url => { window.copiedTrackUrl = url; } },
    }));
    await button(dialog, "Copy link").click();
    const href = new URL(await open.getAttribute("href"), origin);
    assert.equal(await owner.evaluate(() => window.copiedTrackUrl), href.href);
    return href;
  }
  assert.equal((await read()).share_token, null);
  await access.selectOption("link");
  assert.equal(await accessStatus.innerText(), "Restricted");
  await dialog.getByText(/The track stays restricted until/).waitFor();
  await changePermission(() => role.selectOption("listen"));
  await changePermission(() => download.check());
  assert.equal((await read()).share_token, null, "Changing permissions must not publish the track");
  await enable.click();
  await open.waitFor();
  const latest = await copyLink();
  const saved = await read();
  assert.equal(saved.allow_comments, false);
  assert.equal(saved.downloads, true);
  assert.equal(latest.pathname, "/share/" + saved.share_token);
  assert.equal(latest.search, "");
  const listenerNote = "Can you bring the drums up at this cue?";
  await changePermission(() => role.selectOption("comment"));
  await listener.goto(latest.href);
  await verifyAudio(listener, first, 0, firstDigest);
  await button(listener, "Play").click();
  await listener.waitForFunction(() => document.querySelector("audio").currentTime > 0.15);
  await button(listener, "Pause").click();
  await listener.getByLabel("Playback position", { exact: true }).fill("3");
  await button(listener, "Note at 0:03").click();
  await listener.getByRole("textbox", { name: "Your name" }).fill("Listener QA");
  await listener.getByRole("textbox", { name: "Comment" }).fill(listenerNote);
  await button(listener, "Post note").click();
  await listener.locator(".comment").filter({ hasText: listenerNote }).waitFor();
  await button(listener, "Whole track").click();
  const whole = "Keep this energy throughout.";
  await listener.getByRole("textbox", { name: "Comment" }).fill(whole);
  await button(listener, "Post note").click();
  const general = listener.locator(".comment").filter({ hasText: whole });
  await general.getByText("Whole track", { exact: true }).waitFor();
  assert.equal(await general.locator(".comment-content p").innerText(), whole);
  await owner.bringToFront();
  await button(dialog, "Close dialog").click();
  await openShare.click();
  await open.waitFor();
  assert.equal(await role.inputValue(), "comment");
  await changePermission(() => role.selectOption("listen"));
  try {
    await dialog.getByLabel("Link opens").selectOption("mix");
    const exact = await copyLink();
    assert.equal(exact.searchParams.get("mix"), first);
    assert.equal(exact.searchParams.has("at"), false);
    await dialog.getByRole("checkbox", { name: "Include current playhead" }).check();
    const pin = await copyLink();
    assert.equal(pin.searchParams.get("at"), "5.2");
    await button(dialog, "Close dialog").click();
    const second = await upload(owner, secondBytes, true);
    assert.notEqual(first, second);

    await listener.goto(latest.href);
    await verifyAudio(listener, second, 0, secondDigest);
    await listener.getByText("Listen-only link", { exact: true }).waitFor();
    assert.equal(await listener.getByRole("textbox", { name: "Comment" }).count(), 0);
    assert.equal(await listener.getByRole("button", { name: /^Note at / }).count(), 0);
    await listener.getByRole("link", { name: /^Download / }).waitFor();

    await listener.goto(exact.href);
    await verifyAudio(listener, first, 0, firstDigest);
    assert.equal(await listener.locator(".comment").filter({ hasText: listenerNote }).count(), 1);
    assert.equal(await general.count(), 1);
    const check = await read();
    assert.ok(check.versions.find(mix => mix.id === first).comments.some(note => note.body === listenerNote && note.time === 3));
    assert.ok(!check.versions.find(mix => mix.id === second).comments.some(note => note.body === listenerNote));
    const savedNote = listener.locator(".comment").filter({ hasText: comment }).locator(".timestamp");
    await savedNote.click();
    await listener.waitForFunction(() => {
      const audio = document.querySelector("audio");
      return !audio.paused && audio.currentTime >= 1.95 && audio.currentTime < 3;
    });
    await listener.goto(pin.href);
    await verifyAudio(listener, first, 5.2, firstDigest);
    await button(listener, "Open current mix").click();
    await verifyAudio(listener, second, 0, secondDigest);

    for (const [params, message, mix, hash] of [
      [{ mix: first, at: "bad" }, /invalid timestamp/, first, firstDigest],
      [{ mix: first, at: "99999" }, /outside this mix/, first, firstDigest],
      [{ mix: randomUUID(), at: "5.2" }, /linked mix isn’t available/, second, secondDigest],
      [{ at: "5.2" }, /doesn’t identify a mix/, second, secondDigest],
    ]) {
      const target = new URL(latest);
      target.search = new URLSearchParams(params).toString();
      await listener.goto(target.href);
      await listener.getByText(message).waitFor();
      await verifyAudio(listener, mix, 0, hash);
    }

    await openShare.click();
    await open.waitFor();
    assert.equal((await copyLink()).href, latest.href, "Opening Share must preserve an existing link");
    await access.selectOption("restricted");
    assert.equal(await accessStatus.innerText(), "Link is active");
    await button(dialog, "Close dialog").click();
    await listener.goto(pin.href);
    await verifyAudio(listener, first, 5.2, firstDigest);
    await openShare.click();
    assert.equal(await access.inputValue(), "link", "Dismissing a pending restriction keeps the link active");
    await changePermission(() => role.selectOption("comment"));
    await changePermission(() => download.uncheck());
    await listener.goto(pin.href);
    await listener.getByRole("textbox", { name: "Comment" }).waitFor();
    assert.equal(await listener.getByRole("link", { name: /^Download / }).count(), 0);
    await verifyAudio(listener, first, 5.2, firstDigest);
    await revoke();
    await listener.goto(pin.href);
    await listener.getByRole("heading", { name: "Listening link unavailable" }).waitFor();
    assert.equal(await listener.locator("audio").count(), 0);
    await access.selectOption("link");
    await enable.click();
    await open.waitFor();
    assert.notEqual((await copyLink()).pathname, latest.pathname);
  } finally {
    if (!(await dialog.isVisible())) await openShare.click();
    if ((await read()).share_token) await revoke();
  }
}

async function main() {
  const origin = process.argv[2] || "http://127.0.0.1:3250";
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const owner = await browser.newPage();
    const listener = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await owner.goto(origin);
    await checkTrackSharing(owner, listener, origin);
    console.log("Passed explicit track access, listener permissions, latest and pinned recording links, invalid moments and revocation.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkTrackSharing };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
