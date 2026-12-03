// Use the same QA-only Playwright install as check-responsive.cjs.
const assert = require("node:assert/strict");
const { chromium, firefox, webkit } = require("playwright-core");

const origin = new URL(process.argv[2] || "http://127.0.0.1:3250");
const engine = process.argv[3] || "chromium";
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

async function upload(page, audio, revision) {
  await button(page, revision ? "Upload revision" : "Add tracks").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: revision ? "Relay-revision.wav" : "Relay.wav",
    mimeType: "audio/wav",
    buffer: audio,
  });
  if (!revision) {
    await dialog.locator("summary").filter({ hasText: "Mix name and tags" }).click();
  }
  // Producers often reuse an export name across multiple bounces.
  await dialog.getByLabel("Mix name", { exact: true }).fill("Rough bounce");
  await button(dialog, revision ? "Save new mix" : "Add to library").click();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  return new URL(page.url()).searchParams.get("mix");
}

async function check(page) {
  await page.goto(new URL("/try", origin).href);
  const originalFile = await page.request.get(new URL("/demo/audio/original", origin).href);
  const revisedFile = await page.request.get(new URL("/demo/audio/revision", origin).href);
  assert.equal(originalFile.status(), 200);
  assert.equal(revisedFile.status(), 200);
  const first = await upload(page, await originalFile.body(), false);
  assert.ok(first);
  const approval = page.getByRole("region", { name: "Mix approval" });
  const draft = page.getByRole("textbox", { name: "Comment", exact: true });

  await draft.fill("Leave the snare alone.");
  await button(page, "Play").click();
  await page.waitForFunction(() => !document.querySelector("audio").paused);
  await button(approval, "Approve this mix").click();
  await button(approval, "Remove approval").waitFor();
  assert.equal(await draft.inputValue(), "Leave the snare alone.");
  assert.ok(await page.locator("audio").evaluate(el => !el.paused));
  await button(page, "Pause").click();
  await draft.fill("");

  const second = await upload(page, await revisedFile.body(), true);
  assert.ok(second && second !== first);
  await page.reload();
  await button(approval, "Open approved mix").waitFor();
  assert.match(await approval.innerText(), /Rough bounce · Mix 1/);
  await page.setViewportSize({ width: 320, height: 568 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await draft.fill("Keep this note on the second bounce.");
  page.once("dialog", prompt => prompt.dismiss());
  await button(approval, "Open approved mix").click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  assert.equal(await draft.inputValue(), "Keep this note on the second bounce.");
  await draft.fill("");
  await button(approval, "Open approved mix").click();
  await button(approval, "Remove approval").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);

  await page.locator(".version-strip").getByRole("button").first().click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  await button(approval, "Approve this mix instead").click();
  await button(approval, "Remove approval").waitFor();
  await page.reload();
  await button(approval, "Remove approval").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);

  const third = await upload(page, await revisedFile.body(), true);
  assert.notEqual(third, second);
  const history = page.getByRole("group", { name: "Mix history" });
  await history.getByRole("button", { name: /Rough bounce · Mix 1/ }).focus();
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).searchParams.get("mix"), first);
  assert.match(await history.getByRole("button", { pressed: true }).innerText(), /Mix 1/);
  assert.match(await history.getByRole("button", { name: /Approved/ }).innerText(), /Mix 2/);
  assert.match(await history.getByRole("button", { name: /Latest/ }).innerText(), /Mix 3/);
  await button(approval, "Open approved mix").click();
  assert.equal(new URL(page.url()).searchParams.get("mix"), second);
  assert.match(await history.getByRole("button", { pressed: true }).innerText(), /Mix 2/);
  await button(approval, "Remove approval").click();
  await button(approval, "Approve this mix").waitFor();
  await page.reload();
  await button(approval, "Approve this mix").waitFor();
  assert.equal(await button(approval, "Open approved mix").count(), 0);
}

async function main() {
  const browser = await ({ chromium, firefox, webkit }[engine]).launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 922, height: 850 } });
    const errors = [], remoteCalls = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.hostname.endsWith(".supabase.co") || url.pathname.startsWith("/api/")) remoteCalls.push(url.pathname);
    });
    page.setDefaultTimeout(12000);
    await check(page);
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteCalls, []);
    console.log("Passed exact-mix guest approval, persisted revision changes, playback and unsent-note protection.");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
