import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

const useDriver = process.env.AFTERBOUNCE_TEST_BROWSER === "playwright";
const executable = [
  process.env.AFTERBOUNCE_TEST_CHROME,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((bin) => bin && existsSync(bin));

// Exercise the on-disk format before guestRequest opens and upgrades the database.
async function legacyProjectSequenceCheck() {
  const projectId = crypto.randomUUID();
  const [a, b, c] = Array.from({ length: 3 }, () => crypto.randomUUID());
  const legacy = await new Promise((resolve, reject) => {
    const req = indexedDB.open("afterbounce-guest", 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tracks = db.createObjectStore("tracks", { keyPath: "id" });
      tracks.createIndex("project", "project_id");
      db.createObjectStore("projects", { keyPath: "id" }).put({ id: projectId, name: "Session", created_at: "0" });
      db.createObjectStore("audio");
      db.createObjectStore("owners");
      [a, b, c].forEach((id, i) => tracks.put({
        id, project_id: projectId, created_at: String(i), title: "Track " + i, versions: [],
      }));
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  legacy.close();
  const { guestRequest: api } = await import("/lib/guest-library.mjs");
  const route = "projects/" + projectId;
  const order = async () => (await api("projects")).find((row) => row.id === projectId).track_ids.join();
  if (await order() !== [c, b, a].join()) throw Error("Legacy listening order was not preserved");

  const reorder = (track_ids) => api(route + "/order", "PUT", { expected_track_ids: [c, b, a], track_ids });
  const concurrent = await Promise.allSettled([reorder([c, a, b]), reorder([a, b, c])]);
  const saved = concurrent.find((r) => r.status === "fulfilled")?.value.track_ids;
  if (!saved || concurrent.filter((r) => r.status === "rejected" && r.reason.status === 409).length !== 1)
    throw Error("Concurrent sequence edits overwrote each other");
  await reorder(saved);
  await api(route + "/tracks/" + saved[0], "PUT");
  if (await order() !== saved.join()) throw Error("An idempotent file changed the sequence");
  const other = await api("projects", "POST", { name: "Extras" });
  await api("projects/" + other.id + "/tracks/" + saved[0], "PUT");
  try {
    await reorder(saved);
    throw Error("Outdated membership was accepted");
  } catch (error) {
    if (error.status !== 409) throw error;
  }
  await api(route + "/tracks/" + saved[0], "PUT");
  if (await order() !== [saved[1], saved[2], saved[0]].join()) throw Error("Moving back must append");
  await api("library", "DELETE");
}

// This runs inside a fresh Chromium profile. Reloading exercises actual IndexedDB and Blob persistence.
async function browserCheck() {
  const {
    storeGuestMix,
    guestRequest: api,
    guestAudio,
    readGuestCopySnapshot,
  } = await import("/lib/guest-library.mjs");
  const { prepareProfileImage } = await import("/lib/profile-image-client.mjs");
  const { clearGuestProfile, guestProfileKey, blankProfile, profileValues } =
    await import("/lib/producer-profile.mjs");
  const audio = new File(["guest audio fixture"], "Relay.wav", {
    type: "audio/wav",
  });
  const scan = { duration: 10, peaks: Array(160).fill(0.6) };
  const fixture = sessionStorage.getItem("fixture");
  if (!fixture) {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const picture = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    const profile = blankProfile("Relay artist");
    for (const field of ["avatar_image", "banner_image"]) {
      profile[field] = await prepareProfileImage(picture, field);
    }
    localStorage.setItem(
      guestProfileKey,
      JSON.stringify(profileValues(profile)),
    );
    const project = await api("projects", "POST", { name: "Sessions" });
    const track = await storeGuestMix(
      audio,
      { title: "Relay", projectId: project.id },
      scan,
    );
    const first = track.current_version_id;
    if (track.approved_version_id !== null) throw Error("A new track already has approval");
    await api("tracks/" + track.id + "/approval", "PUT", { version_id: first, expected_version_id: null });
    const note = await api("versions/" + first + "/comments", "POST", {
      author: "Guest",
      body: "Bring the kick up",
      time: 3,
    });
    await api("versions/" + first + "/comments", "POST", {
      author: "Producer", body: "Raised it by 2 dB", reply_to: note.id, time: 0,
    });
    const recipe = await api("versions/" + first + "/visualizers", "POST", {
      name: "Intro",
      start: 1,
      end: 4,
      settings: {
        palette: "ice",
        aspect: "9:16",
        style: "orbit",
        intensity: 0.5,
        title: "Relay",
        subtitle: "",
        showTitle: true,
      },
    });
    const reviewed = await readGuestCopySnapshot(track.id);
    const revision = await storeGuestMix(audio, {
      trackId: track.id, label: "Revised", change_note: "  Kick up 2 dB.  ", bpm: 125,
      addressed_comment_id: note.id,
    }, scan);
    if (reviewed.track.current_version_id !== first || reviewed.track.versions.length !== 1 ||
        reviewed.track.versions[0].comments[0].id !== note.id || reviewed.track.versions[0].visualizers[0].id !== recipe.id)
      throw Error("A later revision changed the mix history selected for copying");
    if (await (await guestAudio(reviewed.track.versions[0].id)).text() !== "guest audio fixture")
      throw Error("The reviewed source mix no longer resolves to its original audio");
    if (revision.versions[0].change_note !== "Kick up 2 dB.")
      throw Error("Revision handoff was not saved");
    await api("versions/" + revision.current_version_id, "PATCH", {
      change_note: "Kick up 2 dB, with a shorter tail.",
      expected_change_note: "Kick up 2 dB.",
    });
    try {
      await api("versions/" + revision.current_version_id, "PATCH", {
        bpm: 65, change_note: "", expected_change_note: "Kick up 2 dB.",
      });
      throw Error("Stale mix handoff replaced the newer edit");
    } catch (error) {
      if (error.status !== 409) throw error;
    }
    sessionStorage.setItem(
      "fixture",
      JSON.stringify({
        first,
        noteId: note.id,
        recipeId: recipe.id,
        projectId: project.id,
      }),
    );
    return "reload";
  }
  const profile = JSON.parse(localStorage.getItem(guestProfileKey));
  for (const [field, width, height] of [
    ["avatar_image", 384, 384],
    ["banner_image", 1200, 400],
  ]) {
    const img = new Image();
    img.src = profile[field];
    await img.decode();
    if (img.naturalWidth !== width || img.naturalHeight !== height)
      throw Error("Wrong crop for " + field);
  }
  clearGuestProfile(localStorage);
  if (localStorage.getItem(guestProfileKey))
    throw Error("Guest artwork retained");
  const { first, noteId, recipeId, projectId } = JSON.parse(fixture);
  const [track] = await api("library");
  if (
    track.current_version_id === first ||
    track.approved_version_id !== first ||
    track.versions[0].label !== "Revised"
  )
    throw Error("Revision selection");
  if (track.versions[0].change_note !== "Kick up 2 dB, with a shorter tail." ||
      track.versions[0].bpm !== 125 || track.versions[1].change_note !== "")
    throw Error("Exact-mix handoff after reload");
  if (
    track.versions[1].comments[0].id !== noteId ||
    track.versions[1].comments.length !== 1 ||
    track.versions[1].comments[0].replies?.[0].reply_to !== noteId ||
    track.versions[1].comments[0].replies[0].time !== 3 ||
    track.versions[1].comments[0].resolved ||
    track.versions[0].addressed_comment_id !== noteId ||
    track.versions[1].addressed_comment_id !== null ||
    track.versions[0].comments.length
  )
    throw Error("Original note isolation");
  const recipe = await api("visualizers/" + recipeId);
  if (
    recipe.version_id !== first ||
    recipe.start !== 1 ||
    recipe.settings.palette !== "ice"
  )
    throw Error("Recipe source");
  const stored = await guestAudio(first);
  if (stored.type !== "audio/wav" || (await stored.text()) !== "guest audio fixture")
    throw Error("Original audio bytes or MIME type changed after reload");
  const oldLibrary = await new Promise((resolve, reject) => {
    const request = indexedDB.open("afterbounce-guest");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const legacyKey = "legacy-blob-format";
  await new Promise((resolve, reject) => {
    const tx = oldLibrary.transaction(["tracks", "audio"], "readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
    tx.objectStore("audio").put(audio.slice(0, audio.size, audio.type), legacyKey);
    // Earlier libraries lack approval and handoff fields.
    delete track.approved_version_id;
    delete track.versions[1].change_note;
    delete track.versions[1].addressed_comment_id;
    tx.objectStore("tracks").put(track);
  });
  oldLibrary.close();
  const reopened = (await api("tracks/" + track.id)).versions[1];
  const listed = (await api("library"))[0].versions[1];
  if (reopened.change_note !== "" || listed.change_note !== "" ||
      reopened.addressed_comment_id !== null || listed.addressed_comment_id !== null)
    throw Error("Missing default on a guest mix saved before handoffs");
  const approve = (version_id, expected_version_id) => api("tracks/" + track.id + "/approval", "PUT", {
    version_id, expected_version_id,
  });
  if ((await api("tracks/" + track.id)).approved_version_id !== null || (await api("library"))[0].approved_version_id !== null)
    throw Error("An older track must open without approval");
  const approvals = await Promise.allSettled([
    approve(first, null), approve(track.current_version_id, null),
  ]);
  const winner = approvals.find((outcome) => outcome.status === "fulfilled");
  if (!winner || approvals.filter((outcome) => outcome.status === "rejected" && outcome.reason.status === 409).length !== 1)
    throw Error("Concurrent guest approvals must preserve the first writer");
  const approved = winner.value.approved_version_id;
  if ((await approve(approved, null)).approved_version_id !== approved)
    throw Error("Retry did not acknowledge the saved approval");
  const writers = await Promise.allSettled(
    ["First draft", "Other draft"].map((change_note) =>
      api("versions/" + first, "PATCH", { change_note, expected_change_note: "" }),
    ),
  );
  if (writers.filter((r) => r.status === "fulfilled").length !== 1 ||
      writers.filter((r) => r.status === "rejected" && r.reason.status === 409).length !== 1)
    throw Error("Two editors must not both overwrite the same guest handoff");
  const legacy = await guestAudio(legacyKey);
  if (legacy.type !== stored.type || (await legacy.text()) !== (await stored.text()))
    throw Error("A recording from a previous release could not be reopened");
  const [project] = await api("projects");
  if (project.id !== projectId || project.track_ids[0] !== track.id)
    throw Error("Project after reload");
  await api("projects/" + project.id + "/tracks/" + track.id, "DELETE");
  if ((await api("projects"))[0].track_ids.length)
    throw Error("Project removal");
  const attempts = await Promise.allSettled(
    [1, 2].map((n) =>
      api("visualizers/" + recipeId, "PATCH", { ...recipe, name: "Edit " + n }),
    ),
  );
  if (
    attempts.filter((r) => r.status === "rejected" && r.reason.status === 409)
      .length !== 1
  )
    throw Error("Lost update");
  const other = await storeGuestMix(audio, { title: "Unrelated" }, scan);
  try {
    await approve(other.current_version_id, approved);
    throw Error("Approved another track’s mix");
  } catch (error) {
    if (error.status !== 400) throw error;
  }
  if ((await api("tracks/" + track.id)).approved_version_id !== approved)
    throw Error("Approval changed during unrelated edits");
  if ((await approve(null, approved)).approved_version_id !== null || (await approve(null, approved)).approved_version_id !== null)
    throw Error("Clearing approval should be retryable");
  for (const fields of [
    { title: "Initial mix", addressed_comment_id: noteId },
    { trackId: other.id, addressed_comment_id: noteId },
    { trackId: track.id, addressed_comment_id: crypto.randomUUID() },
  ]) {
    try {
      await storeGuestMix(audio, fields, scan);
      throw Error("Invalid source note unexpectedly accepted");
    } catch (error) {
      if (error.status !== 400) throw error;
    }
  }
  const afterRejection = await api("library");
  if (afterRejection.length !== 2 ||
      afterRejection.find((item) => item.id === track.id).current_version_id !== track.current_version_id ||
      afterRejection.find((item) => item.id === other.id).versions.length !== 1)
    throw Error("Rejected source note changed the library");
  await api("comments/" + noteId, "PATCH", { resolved: true });
  if ((await api("tracks/" + track.id)).versions[0].addressed_comment_id !== noteId)
    throw Error("Resolving the original note lost its revision link");
  await api("library", "DELETE");
  if ((await api("library")).length || (await api("projects")).length)
    throw Error("Clear browser workspace");
  try {
    await guestAudio(first);
    throw Error("Audio retained");
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  return "ok";
}

test(
  "guest audio, source-specific edits, projects and profile artwork survive a browser reload",
  {
    skip:
      !useDriver && !executable && "Set AFTERBOUNCE_TEST_CHROME to run the IndexedDB checks.",
    timeout: 20000,
  },
  async (t) => {
    const report = Promise.withResolvers();
    const allowed = new Set([
      "/lib/guest-library.mjs",
      "/lib/comment-threads.mjs",
      "/lib/project-order.mjs",
      "/lib/producer-profile.mjs",
      "/lib/profile-image.mjs",
      "/lib/profile-image-client.mjs",
      "/lib/hosted-validation.mjs",
      "/lib/recipe-validation.mjs",
      "/lib/visualizer-styles.mjs",
      "/lib/visualizer-titles.mjs",
      "/lib/demo-master.mjs",
      "/lib/sample-review.mjs",
    ]);
    const server = createServer(async (req, res) => {
      if (req.url === "/report") {
        const chunks = [];
        for await (const part of req) chunks.push(part);
        res.end("ok");
        report.resolve(Buffer.concat(chunks).toString());
      } else if (req.url === "/") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(useDriver ? "<!doctype html>" : '<script type="module" src="/check.js"></script>');
      } else if (req.url === "/check.js") {
        res.writeHead(200, { "Content-Type": "text/javascript" });
        res.end(
          `const report = (body) => fetch("/report", {method: "POST", body});
           (sessionStorage.getItem("fixture") ? Promise.resolve() : (${legacyProjectSequenceCheck})())
             .then(() => (${browserCheck})())
             .then(result => result === "reload" ? location.reload() : report(result))
             .catch(error => report(error.stack || String(error)));`,
        );
      } else if (allowed.has(req.url)) {
        res.writeHead(200, { "Content-Type": "text/javascript" });
        res.end(await readFile(new URL(".." + req.url, import.meta.url)));
      } else {
        res.writeHead(404).end();
      }
    });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    const origin = "http://127.0.0.1:" + server.address().port;
    t.after(() => {
      server.closeAllConnections();
      server.close();
    });
    if (useDriver) {
      const { chromium } = createRequire(import.meta.url)("playwright-core");
      let phase = "launching pinned Chromium";
      t.after(() => {
        if (phase !== "complete") t.diagnostic("Guest fixture stopped while " + phase);
      });
      const browser = await chromium.launch();
      t.after(() => browser.close());
      const page = await browser.newPage();
      phase = "opening the fixture";
      await page.goto(origin);
      phase = "upgrading an older project and reordering tracks";
      await page.evaluate(legacyProjectSequenceCheck);
      phase = "saving the guest library and profile";
      assert.equal(await page.evaluate(browserCheck), "reload");
      phase = "reloading the same origin";
      await page.reload();
      phase = "reopening and validating the saved data";
      assert.equal(await page.evaluate(browserCheck), "ok");
      phase = "complete";
      return;
    }

    const profile = await mkdtemp(path.join(tmpdir(), "afterbounce-guest-test-"));
    const chrome = spawn(
      executable,
      [
        "--headless",
        "--disable-gpu",
        "--disable-background-networking",
        "--no-first-run",
        "--user-data-dir=" + profile,
        origin,
      ],
      { stdio: "ignore" },
    );
    const stopped = new Promise((resolve) => chrome.once("close", resolve));
    chrome.on("error", report.reject);
    chrome.once("exit", (code) =>
      report.reject(
        new Error("Browser closed before reporting (" + code + ")."),
      ),
    );
    t.after(async () => {
      chrome.kill();
      await stopped;
      await rm(profile, { recursive: true, force: true, maxRetries: 3 });
    });
    assert.equal(await report.promise, "ok");
  },
);
