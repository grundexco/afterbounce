// Hosted, signed out. All exports stay in browser memory and use public samples.
const assert = require("node:assert/strict");
const pw = require("playwright-core");

async function check(base, engine) {
  const browser = await pw[engine].launch(
    engine === "firefox"
      ? {
          firefoxUserPrefs: {
            "browser.privatebrowsing.autostart": true,
            "media.volume_scale": "0.0",
          },
        }
      : { args: engine === "chromium" ? ["--mute-audio"] : [] },
  );
  const mobile = engine === "webkit";
  const p = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1360, height: 820 },
  });
  const issues = [];
  p.on("pageerror", (e) => issues.push(e.message));
  await p.route("**/*", (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (
      url.origin !== base ||
      url.pathname.startsWith("/api/") ||
      !["GET", "HEAD"].includes(request.method())
    ) {
      issues.push("Unexpected request " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const btn = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" });
  const start = async (end) => {
    await p.getByRole("slider", { name: "Clip end" }).fill(String(end));
    await btn("Export video").click();
    await p.getByRole("progressbar").waitFor();
  };
  p.setDefaultTimeout(16000);
  try {
    await p.goto(base + "/");
    await p
      .getByRole("link", { name: "Try the visualizer", exact: true })
      .click();
    await btn("Halation").click();
    await btn("Violet").click();
    const bounds = await p
      .locator(".film-room")
      .evaluate((el) => [
        el.offsetHeight,
        innerHeight,
        document.documentElement.scrollWidth,
        innerWidth,
      ]);
    assert(
      bounds[0] <= bounds[1] && bounds[2] <= bounds[3] + 1,
      JSON.stringify(bounds),
    );
    await start(7);
    await btn("Project").click();
    await p.getByRole("heading", { name: "Recent videos" }).waitFor();
    await btn("All tracks").click();
    await p.getByText(/^Exporting \d+%$/).waitFor();
    await btn(/^Window Seat/).click();
    await btn("Make a visualizer").click();
    await btn("1:1").click();
    await start(2);
    await p.getByText("Waiting for the previous video").waitFor();
    await btn("Make another").click();
    await start(3);
    await btn("Cancel export").click();
    await btn("Project").click();
    const links = p.getByRole("link", { name: /Download (MP4|WEBM)/ });
    await links.waitFor();
    assert.equal(await links.count(), 1);
    await p.getByText("Preview video").click();
    await p.waitForFunction(() => {
      const v = document.querySelector(".session-videos video");
      return v?.videoWidth === 900 && v.videoHeight === 900;
    });
    await btn("All tracks").click();
    await btn(/^Side Street/).click();
    await links.waitFor();
    assert.equal(await links.count(), 1);
    await p.getByText("Preview video").click();
    await p.waitForFunction(() => {
      const v = document.querySelector(".session-videos video");
      return v?.videoWidth === 720 && v.videoHeight === 1280;
    });
    assert.deepEqual(issues, []);
    console.log(
      engine,
      "passed queued exports, cancellation, both track previews and downloads.",
    );
  } finally {
    await browser.close();
  }
}

const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
check(url.origin, process.argv[3] || "chromium").catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
