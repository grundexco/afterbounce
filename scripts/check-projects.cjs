// Smoke-test the guest Projects workspace. Only local files and browser state change.
const { chromium, webkit, firefox } = require("playwright-core");
const assert = require("node:assert/strict");

async function run(base, engine) {
  const origin = new URL(base);
  assert(
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
      origin.origin === "https://afterbounce.vercel.app",
  );
  const browser = await { chromium, webkit, firefox }[engine].launch();
  try {
    for (const width of [1280, 375]) {
      const p = await browser.newPage({
        viewport: { width, height: 860 },
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      const errors = [];
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => errors.push(e.name));
      p.on("dialog", (d) => {
        errors.push("Unexpected prompt");
        return d.dismiss();
      });
      await p.route("**/*", (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (
          url.origin !== origin.origin ||
          !["GET", "HEAD"].includes(req.method()) ||
          url.pathname.startsWith("/api/")
        ) {
          errors.push(req.method() + " outside guest flow");
          return route.abort();
        }
        return route.continue();
      });
      const button = (name) =>
        p.getByRole("button", { name, exact: typeof name === "string" });
      const fits = async () =>
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
      await p.goto(origin.origin + "/demo/listen");
      await button(/After Hours/).waitFor();
      assert.equal(await p.locator(".project-covers button").count(), 3);
      assert.equal(
        await p.getByRole("navigation", { name: "Workspace" }).count(),
        0,
      );
      for (const name of ["Activity", "Library", "All tracks", "Manage tracks"])
        assert.equal(await button(name).count(), 0);
      await fits();
      await button(/After Hours/).click();
      await button(/^Side Street/).click();
      await button("Make a visualizer").waitFor();
      assert.equal(
        await p
          .getByRole("group", { name: "Mix history" })
          .getByRole("button")
          .count(),
        4,
      );
      await button("Share track").click();
      await p.getByRole("dialog", { name: "Share your music" }).waitFor();
      assert.equal(await button("Copy link").count(), 0);
      await button("Close dialog").click();
      await button("Make a visualizer").click();
      await button("1:1").click();
      const preview = p.getByLabel("Visualizer preview");
      await p.waitForFunction(() => {
        const canvas = document.querySelector(".film-stage canvas");
        return canvas && canvas.width > 0 && canvas.width === canvas.height;
      });
      assert(await preview.isVisible());
      await button("9:16").click();
      await p.waitForFunction(() => {
        const canvas = document.querySelector(".film-stage canvas");
        return canvas && canvas.height > canvas.width;
      });
      await fits();
      await button("Project").click();

      // Only an explicit Add version should append to an existing track.
      const { demoWav } = await import("../lib/demo-audio.js");
      await button("+ Add tracks").click();
      const rows = p
        .locator(".room-row .row-title")
        .filter({ hasText: "Moon Glow" });
      await p.locator('input[type="file"][name="file"]').setInputFiles(
        ["Moon_Glow.wav", "Moon_Glow_v2.wav"].map((name, i) => ({
          name,
          mimeType: "audio/wav",
          buffer: demoWav(i > 0),
        })),
      );
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(), 2);
      await rows.first().click();
      await button("+ Add version").waitFor();
      await button("Projects").click();
      await button(/After Hours/).click();
      assert.equal(await rows.count(), 2);
      await p.reload();
      await button(/After Hours/).click();
      await button(/^Side Street/).waitFor();
      assert.equal(await rows.count(), 0);
      await p.getByRole("link", { name: "Sign in", exact: true }).click();
      await button("Show password").click();
      assert.equal(
        await p.locator("#login-password").getAttribute("type"),
        "text",
      );
      await button("Hide password").click();
      assert.equal(
        await p.locator("#login-password").getAttribute("type"),
        "password",
      );
      assert.deepEqual(errors, []);
      await p.close();
      console.log(
        engine,
        width,
        "Projects, guest privacy, visualizer formats, separate imports, guest reset and login visibility passed",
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
