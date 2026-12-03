// Run against an isolated local producer workspace. Hosted QA supplies its own disposable sign-in.
const assert = require("node:assert/strict");
const { chromium, firefox, webkit } = require("playwright-core");
const { createSampleProject } = require("./check-project-order.cjs");

const button = (root, name) => root.getByRole("button", { name, exact: true });

async function checkProjectLink(owner, listener) {
  const base = new URL(owner.url()).origin;
  const titles = ["First light", "Room tone"];
  const name = "Work in progress";
  const { projectId, ids } = await createSampleProject(owner, name, titles);
  const share = button(owner, "Share project");
  const dialog = owner.getByRole("dialog");
  const link = dialog.getByRole("link", { name: "Open project player" });
  const create = button(dialog, "Create project link");
  const revoke = button(dialog, "Turn off project link");
  await share.click();
  await create.waitFor();
  const ownedProject = async () => (await (await owner.request.get(base + "/api/projects")).json()).find(p => p.id === projectId);
  assert.equal((await ownedProject()).share_token, null);
  await create.click();
  await link.waitFor();
  const href = await link.getAttribute("href");
  const url = new URL(href, base);
  const token = url.pathname.split("/").pop();
  const manifest = base + "/api/shared-projects/" + token;
  const audio = mix => manifest + "/audio/" + mix;
  await listener.goto(url.href);
  await listener.getByRole("heading", { name, exact: true }).waitFor();
  const read = async () => {
    const response = await listener.request.get(manifest);
    assert.equal(response.status(), 200);
    return (await response.json()).tracks;
  };
  const sequence = listener.getByRole("list", { name: "Project listening order" });
  const titlesInRoom = sequence.getByRole("heading", { level: 2 });
  assert.deepEqual(await titlesInRoom.allTextContents(), titles);
  const original = await read();
  assert.deepEqual(original.map(t => t.id), ids);
  for (const row of original) assert.deepEqual(Object.keys(row).sort(), ["duration", "id", "label", "peaks", "title", "version_id"]);
  assert.ok(await listener.locator("audio").evaluate(el => el.paused));
  const playFirst = button(listener, "Play latest mix of First light");
  await playFirst.focus();
  await listener.keyboard.press("Enter");
  await listener.waitForFunction(() => {
    const el = document.querySelector("audio");
    return el && !el.paused && el.currentTime > 0;
  });
  // A real ended event should advance inside the same player.
  await listener.locator("audio").evaluate(el => { el.currentTime = el.duration - .15; });
  await button(listener, "Pause latest mix of Room tone").waitFor();
  await listener.waitForFunction(() => !document.querySelector("audio").paused && document.querySelector("audio").currentTime > 0);
  assert.equal(await listener.locator("audio").count(), 1);
  await button(listener, "Pause latest mix of Room tone").click();

  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await button(owner, "Arrange tracks").click();
  await button(dialog, "Move Room tone earlier").click();
  await button(dialog, "Save order").click();
  await dialog.waitFor({ state: "hidden" });
  await button(owner, "Open track First light").click();
  await button(owner, "Upload revision").click();
  await button(dialog, "Use sample revision").click();
  await button(dialog, "Save new mix").click();
  await dialog.waitFor({ state: "hidden" });
  // This tab still shows the earlier version. The failed audio request must explain the change.
  await playFirst.click();
  await listener.getByRole("status").filter({ hasText: "The project changed" }).waitFor();
  assert.deepEqual(await titlesInRoom.allTextContents(), [titles[1], titles[0]]);
  await listener.reload();
  const updated = await read();
  assert.deepEqual(updated.map(t => t.id), [ids[1], ids[0]]);
  assert.notEqual(updated[1].version_id, original[0].version_id);
  assert.equal((await listener.request.get(audio(original[0].version_id))).status(), 404);
  const range = await listener.request.get(audio(updated[1].version_id), { headers: { Range: "bytes=0-3" } });
  assert.equal(range.status(), 206);
  assert.equal((await range.body()).toString(), "RIFF");
  await playFirst.waitFor();
  assert.deepEqual(await titlesInRoom.allTextContents(), [titles[1], titles[0]]);
  const heard = await listener.request.get(audio(updated[1].version_id));
  const expected = await listener.request.get(base + "/demo/audio/revision");
  assert.equal(heard.status(), 200);
  assert.equal(expected.status(), 200);
  assert.ok((await heard.body()).equals(await expected.body()), "The project listener received the wrong revision");
  await listener.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  for (const [width, height, colorScheme] of [[390,844,"light"],[568,320,"dark"],[1440,900,"dark"]]) {
    await listener.setViewportSize({ width, height });
    await listener.emulateMedia({ colorScheme });
    assert.ok(await listener.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const issues = await listener.evaluate(async () => (await window.axe.run()).violations.map(rule => rule.id));
    assert.deepEqual(issues, [], "Public project accessibility");
  }

  await button(owner.getByRole("navigation", { name: "Breadcrumb" }), name).click();
  await share.click();
  await revoke.click();
  await create.waitFor();
  assert.equal((await listener.request.get(manifest)).status(), 404);
  assert.equal((await listener.request.get(audio(updated[1].version_id))).status(), 404);
  await listener.reload();
  await listener.getByText(/link unavailable/i).first().waitFor();
  assert.equal(await listener.locator("audio").count(), 0);
  await create.click();
  await link.waitFor();
  assert.notEqual(await link.getAttribute("href"), href);
  assert.equal((await listener.request.get(manifest)).status(), 404);
  await revoke.click();
  await create.waitFor();
}

async function main() {
  const base = new URL(process.argv[2]);
  assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "Use a disposable local workspace for these sample uploads");
  const engine = process.argv[3] || "chromium";
  const browser = await ({ chromium, firefox, webkit }[engine]).launch();
  try {
    const owner = await browser.newPage();
    const listener = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    for (const page of [owner, listener]) {
      page.setDefaultTimeout(15000);
      page.on("pageerror", error => errors.push(error.message));
    }
    await owner.goto(base.href);
    await checkProjectLink(owner, listener);
    assert.deepEqual(errors, []);
    console.log("Passed project link creation, signed-out playback, sequence, revisions, access removal and link renewal.");
  } finally {
    await browser.close();
  }
}

module.exports = { checkProjectLink };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
