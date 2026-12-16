const {tool,look}=require("./studio-tools.cjs");
// The caller provides a fresh browser context, a disposable empty account and its cleanup.
const assert = require("node:assert/strict");
const { createHash, randomBytes, randomUUID } = require("node:crypto");
const { upload } = require("./check-mix-approval.cjs");

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const link = (scope, name) => scope.getByRole("link", { name, exact: true });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function guestRecord(page, trackId) {
  return page.evaluate(async (id) => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("afterbounce-guest");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const row = db.transaction("tracks").objectStore("tracks").get(id);
        row.onsuccess = () => resolve(row.result);
        row.onerror = () => reject(row.error);
      });
    } finally {
      db.close();
    }
  }, trackId);
}

async function addNote(page, time, body, author) {
  await page.getByLabel("Playback position", { exact: true }).fill(String(time));
  await page.getByRole("button", { name: /^Note at / }).click();
  if (author) await page.getByLabel("Your name", { exact: true }).fill(author);
  await page.getByLabel("Comment", { exact: true }).fill(body);
  await button(page, "Post note").click();
  const matching = page.locator(".comment").filter({ hasText: body });
  const note = author ? matching.filter({ hasText: author }) : matching;
  await note.waitFor();
  return note;
}

async function checkedBody(page, url) {
  const response = await page.request.get(url);
  assert.equal(response.status(), 200);
  return response.body();
}

async function seedGuest(page, origin) {
  await page.goto(origin + "/try");
  const first = await checkedBody(page, origin + "/demo/audio/original");
  const second = await checkedBody(page, origin + "/demo/audio/revision");
  const third = Buffer.from(second);
  const {offset,size}=require("./qa-pcm.cjs").dataChunk(third);
  for (let n = offset; n + 1 < offset+size; n += 2)
    third.writeInt16LE(Math.round(third.readInt16LE(n) * 0.7), n);
  const hashes = [first, second, third].map(digest);
  assert.equal(new Set(hashes).size, 3);
  await upload(page, first, false);
  const originalUrl = page.url();
  const note = await addNote(page, 2.4, "Trim the attack on this bounce.");
  await button(note, "Resolve note").click();
  await button(page, "Approve this mix").click();
  await button(page, "Remove approval").waitFor();
  await link(page, "Make visualizer").click();
  await look(page,"Ink bloom");
  await button(page, "Ember palette").click();
  await tool(page,"Clip");for (const [label, value] of [["Hook start seconds", "0.5"], ["Hook end seconds", "2.5"]]) {
    const input = page.getByLabel(label);
    await input.fill(value);
    await input.press("Enter");
  }
  await tool(page,"Export");await page.getByLabel("Visualizer name").fill("Attack study");
  await button(page, "Save visualizer").click();
  await page.waitForURL(/recipe=/);
  await page.goto(originalUrl);

  // Link the revision to a resolved note from an older mix with the same label.
  await button(page, "Upload revision").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({ name: "Relay-revision.wav", mimeType: "audio/wav", buffer: second });
  await dialog.getByLabel("Mix name", { exact: true }).fill("Rough bounce");
  await dialog.getByLabel("What changed?", { exact: true }).fill("Shortened the attack.");
  const feedback = dialog.getByLabel("Feedback addressed", { exact: true });
  const cue = await feedback.getByRole("option", { name: /^0:02\.40 .*Trim the attack/ }).getAttribute("value");
  await feedback.selectOption(cue);
  assert.match(await dialog.locator(".feedback-preview strong").innerText(), /0:02\.40/);
  await button(dialog, "Save new mix").click();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
  await addNote(page, 3.2, "Compare the second bounce here.");

  await upload(page, third, true);
  await addNote(page, 4.6, "This is the final print.");
  const url = new URL(page.url());
  const source = await guestRecord(page, url.searchParams.get("track"));
  const [latest, middle, original] = source.versions;
  assert.deepEqual(source.versions.map(v => v.comments[0].time), [4.6, 3.2, 2.4]);
  assert.equal(original.comments[0].resolved, true);
  assert.equal(original.visualizers[0].start, 0.5);
  assert.equal(original.visualizers[0].end, 2.5);
  assert.equal(middle.addressed_comment_id, original.comments[0].id);
  assert.equal(source.approved_version_id, original.id);
  assert.equal(source.current_version_id, latest.id);
  // A second same-titled guest track must remain outside the single-track consent.
  await page.goto(origin + "/try");
  await upload(page, first, false);
  const unrelatedId = new URL(page.url()).searchParams.get("track");
  assert.notEqual(unrelatedId, source.id);
  url.searchParams.set("mix", middle.id);
  await page.goto(url.href);
  await button(page, "Share track").waitFor();
  return { source, hashes: hashes.reverse(), guestUrl: url.href };
}

function compareMix(before, after) {
  assert.notEqual(after.id, before.id);
  for (const key of ["label", "filename", "bpm", "musical_key", "size", "mime", "change_note", "peaks"])
    assert.deepEqual(after[key], before[key], key);
  assert.ok(Math.abs(after.duration - before.duration) < 1e-6, "Audio duration changed by more than a microsecond");
  assert.equal(Date.parse(after.created_at), Date.parse(before.created_at));
  assert.equal(after.comments.length, before.comments.length);
  assert.equal(after.visualizers.length, before.visualizers.length);
  for (const [i, note] of before.comments.entries()) {
    const copy = after.comments[i];
    assert.notEqual(copy.id, note.id);
    assert.equal(copy.version_id, after.id);
    assert.equal(Date.parse(copy.created_at), Date.parse(note.created_at));
    for (const key of ["author", "body", "time", "resolved"]) assert.equal(copy[key], note[key]);
  }
  for (const [i, recipe] of before.visualizers.entries()) {
    const copy = after.visualizers[i];
    assert.notEqual(copy.id, recipe.id);
    assert.equal(copy.version_id, after.id);
    for (const key of ["name", "start", "end", "settings", "revision"]) assert.deepEqual(copy[key], recipe[key]);
    for (const key of ["created_at", "updated_at"]) assert.equal(Date.parse(copy[key]), Date.parse(recipe[key]));
  }
}

async function shareGuest(page) {
  await button(page, "Share track").click();
  await link(page.getByRole("dialog"), "Continue to copy").press("Enter");
}

// signIn fills and submits the ordinary sign-in form and returns the disposable account's email.
async function checkGuestCopy(page, origin, signIn) {
  const privateLibrary = async () => {
    const response = await page.request.get(origin + "/api/library");
    assert.equal(response.status(), 200);
    return response.json();
  };
  const writes = [];
  page.on("request", req => {
    const path = new URL(req.url()).pathname;
    if (req.method() !== "GET" && (/^\/api\/(guest-copy|uploads)\//.test(path) || path.startsWith("/storage/v1/object/")))
      writes.push(path);
  });
  const { source, hashes, guestUrl } = await seedGuest(page, origin);
  const save = link(page, "Save track to account");
  await save.waitFor();
  const target = await save.boundingBox();
  assert.ok(target && target.height >= 44 && target.width >= 44, "Private save needs a full touch target");
  const accountMenu = page.getByRole("button", { name: /^Account menu for / });
  await accountMenu.click();
  const ordinarySignIn = page.getByRole("menuitem", { name: "Sign in", exact: true });
  await ordinarySignIn.click();
  await page.waitForURL(url => url.pathname === "/login" && !url.searchParams.has("next"));
  await page.goBack();
  await save.waitFor();
  assert.equal(page.url(), guestUrl);
  await save.press("Enter");
  await page.waitForURL(url => url.pathname === "/login");
  assert.deepEqual(writes, [], "Opening either sign-in path must leave guest files in this browser");
  const email = await signIn(page);
  const selectedMix = new URL(guestUrl).searchParams.get("mix");
  const consent = url => url.pathname === "/guest-copy/" + source.id && url.searchParams.get("mix") === selectedMix;
  await page.waitForURL(url => consent(url) || url.pathname === "/onboarding");
  if (new URL(page.url()).pathname === "/onboarding") {
    await page.getByLabel("Artist name").fill("QA Producer");
    await button(page, "Continue").press("Enter");
    await page.getByRole("button", { name: /^Review guest track/i }).press("Enter");
    await page.waitForURL(consent);
  }
  await page.getByText(email, { exact: false }).first().waitFor();
  await page.getByRole("heading", { name: "Copy to your private library" }).waitFor();
  await button(page, "Copy to my library").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Consent overflows the viewport");
  assert.match(await page.locator("main").innerText(), new RegExp(source.title));
  assert.match(await page.locator("main").innerText(), /3\s+mix(?:es)?/i);
  assert.match(await page.locator("main").innerText(), /3\s+notes/i);
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const violations = await page.locator("main").evaluate(async el =>
    (await window.axe.run(el)).violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(n => n.target) })));
  assert.deepEqual(violations, [], "Accessibility violations in guest copy consent");
  const accept = button(page, "Copy to my library");
  const cancel = link(page, "Back to guest track");
  await accept.focus();
  await page.keyboard.press("Tab");
  // On macOS, Safari's default keyboard navigation uses Option-Tab to include links.
  if (!(await cancel.evaluate(el => el === document.activeElement)) &&
      page.context().browser().browserType().name() === "webkit") {
    await accept.focus();
    await page.keyboard.press("Alt+Tab");
  }
  assert.ok(await cancel.evaluate(el => el === document.activeElement), "Cancel must follow Copy in keyboard order");
  await page.keyboard.press("Enter");
  await button(page, "Share track").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("track"), source.id);
  assert.equal(new URL(page.url()).searchParams.get("mix"), selectedMix);
  assert.deepEqual(await privateLibrary(), []);
  await shareGuest(page);
  await page.waitForURL(consent);
  await button(page, "Copy to my library").waitFor();
  assert.deepEqual(writes, [], "Guest files or copy metadata left before consent");

  // Lose the response after the server commits. A retry must find the same private track.
  const complete = "**/api/guest-copy/complete";
  let committed = false;
  await page.route(complete, async route => {
    const response = await route.fetch();
    committed = response.ok();
    await route.abort("failed");
  });
  await button(page, "Copy to my library").press("Enter");
  await button(page, "Retry copy").waitFor();
  assert.ok(committed, "The injected failure must occur after successful finalization");
  const [receipt] = await privateLibrary();
  assert.ok(receipt);
  await page.unroute(complete);
  await button(page, "Retry copy").click();
  await page.waitForURL(url => url.pathname === "/" && url.searchParams.get("track") === receipt.id &&
    url.searchParams.get("mix") === receipt.current_version_id);
  const library = await privateLibrary();
  assert.equal(library.length, 1);
  const [copy] = library;
  assert.equal(await save.count(), 0, "The account copy must not offer to import itself");
  assert.notEqual(copy.id, source.id);
  assert.equal(copy.id, receipt.id);
  assert.equal(copy.title, source.title);
  assert.equal(copy.tags, source.tags);
  assert.equal(copy.share_token, null);
  assert.equal(Date.parse(copy.created_at), Date.parse(source.created_at));
  assert.equal(copy.versions.length, 3);
  const signedOut = await page.context().browser().newContext();
  try {
    const response = await signedOut.request.get(origin + "/api/audio/" + copy.current_version_id);
    assert.equal(response.status(), 401, "Private audio must require its owner to sign in");
    const otherPage = await signedOut.newPage();
    await otherPage.goto(origin + "/try");
    await button(otherPage, "Choose audio files").waitFor();
    assert.ok(!(await guestRecord(otherPage, source.id)), "Guest source leaked into another context");
  } finally {
    await signedOut.close();
  }
  for (const [i, version] of copy.versions.entries()) {
    compareMix(source.versions[i], version);
    assert.equal(version.track_id, copy.id);
    assert.equal(digest(await checkedBody(page, origin + "/api/audio/" + version.id)), hashes[i]);
  }
  const [latest, middle, original] = copy.versions;
  assert.equal(copy.current_version_id, latest.id);
  assert.equal(copy.approved_version_id, original.id);
  assert.equal(middle.addressed_comment_id, original.comments[0].id);
  await button(page, "Share track").click();
  const share = page.getByRole("dialog", { name: "Share track" });
  const access = share.getByLabel("Track link access");
  assert.equal(await access.inputValue(), "restricted");
  const listenerContext = await page.context().browser().newContext();
  try {
    const listener = await listenerContext.newPage();
    await access.selectOption("link");
    assert.equal((await privateLibrary())[0].share_token, null);
    await button(share, "Create listening link").press("Enter");
    const open = link(share, "Open track");
    await open.waitFor();
    const listeningUrl = new URL(await open.getAttribute("href"), origin);
    await button(share, "Close dialog").click();
    await listener.goto(listeningUrl.href);
    await listener.locator(".comment").filter({ hasText: latest.comments[0].body }).waitFor();
    assert.equal(await link(listener, "Save track to account").count(), 0);
    await listener.waitForFunction(() => document.querySelector("audio")?.readyState >= 1);
    const publicAudio = await listener.locator("audio").evaluate(el => el.currentSrc);
    assert.equal(digest(await checkedBody(listener, publicAudio)), hashes[0]);
    await listener.getByLabel("Playback position", { exact: true }).fill(String(latest.comments[0].time));
    await button(listener, "Play").press("Enter");
    const caption = listener.getByRole("note", { name: "Comment at playhead" });
    await caption.getByText(latest.comments[0].body, { exact: true }).waitFor();
    await listener.waitForFunction(() => !document.querySelector("audio").paused);
    await button(listener, "Pause").click();
    await page.bringToFront();
    await button(page, "Share track").click();
    await access.selectOption("restricted");
    await button(share, "Turn off track link").press("Enter");
    await share.getByText("This track has no listening link.").waitFor();
    assert.equal((await privateLibrary())[0].share_token, null);
    await listener.goto(listeningUrl.href);
    await listener.getByRole("heading", { name: "Listening link unavailable" }).waitFor();
    assert.equal(await listener.locator("audio").count(), 0);
  } finally {
    await listenerContext.close();
  }

  const missing = await page.context().newPage();
  try {
    await missing.goto(origin + "/guest-copy/" + randomUUID());
    await missing.getByRole("heading", { name: "Guest track unavailable" }).waitFor();
    await link(missing, "Back to guest library").waitFor();
  } finally {
    await missing.close();
  }
  for (const [i, originalMix] of source.versions.entries()) {
    const url = new URL(guestUrl);
    url.searchParams.set("mix", originalMix.id);
    await page.goto(url.href);
    await page.waitForFunction(() => {
      const audio = document.querySelector("audio");
      return audio?.readyState >= 1 && audio.currentSrc.startsWith("blob:");
    });
    const checksum = await page.locator("audio").evaluate(async el => {
      const bytes = await (await fetch(el.currentSrc)).arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
    });
    assert.equal(checksum, hashes[i], "Original guest mix should still be playable in the same browser");
  }
  assert.deepEqual(await guestRecord(page, source.id), source);
  const writeCount = writes.length;
  await save.click();
  const reopen = link(page, "Open copied track");
  await reopen.waitFor();
  await reopen.click();
  await page.waitForURL(url => url.pathname === "/" && url.searchParams.get("track") === copy.id);
  assert.equal(writes.length, writeCount, "Opening the existing copy must not upload it again");
  assert.equal((await privateLibrary()).length, 1);

  // Measure the gallery in its own tab; the preceding mix may still be loading metadata.
  const galleryPage = await page.context().newPage();
  try {
    await checkPrivateGallery(galleryPage, origin, copy, middle, hashes);
  } finally {
    await galleryPage.close();
  }
}

async function checkPrivateGallery(page, origin, copy, middle, hashes) {
  // Studio must resolve the copied note on its original private mix, even with duplicate labels.
  const audioPaths = [];
  const trackAudio = req => {
    const path = new URL(req.url()).pathname;
    if (path.startsWith("/api/audio/")) audioPaths.push(path);
  };
  page.on("request", trackAudio);
  await page.goto(origin + "/?" + new URLSearchParams({ view: "review", track: copy.id, mix: middle.id }));
  const gallery = page.getByRole("region", { name: "Saved visualizers" });
  const savedLook = gallery.getByRole("link", { name: /Attack study/ });
  await savedLook.scrollIntoViewIfNeeded();
  await savedLook.locator("canvas").waitFor();
  assert.equal(await gallery.getByRole("button", { name: /^Show (all|fewer)\b/ }).count(), 0,
    "A single copied recipe should be immediately accessible");
  await page.waitForFunction(id => {
    const audio = document.querySelector("audio");
    return audio?.readyState >= 1 && audio.paused && audio.currentTime === 0 &&
      new URL(audio.currentSrc).pathname === "/api/audio/" + id;
  }, middle.id);
  page.off("request", trackAudio);
  assert.ok(audioPaths.every(path => path === "/api/audio/" + middle.id),
    "A saved preview must not request a different private recording");
  const copiedNote = middle.comments[0];
  await page.locator(".comment").filter({ hasText: copiedNote.body }).getByRole("button", { name: /^Play note at/ }).click();
  await link(page, "Make visualizer from note").click();
  await page.waitForURL(url => url.pathname === "/visualizer/" + middle.id && url.searchParams.get("note") === copiedNote.id);
  const hookStart = page.getByLabel("Hook start seconds", { exact: true });
  await hookStart.waitFor();
  assert.equal(Number(await hookStart.inputValue()), copiedNote.time);
  await link(page, "Back to note").click();
  await page.getByRole("region", { name: "Selected note" }).getByText(copiedNote.body, { exact: true }).waitFor();
  const returnedMix = new URL(page.url()).searchParams;
  assert.equal(returnedMix.get("view"), "review");
  assert.equal(returnedMix.get("track"), copy.id);
  assert.equal(returnedMix.get("mix"), middle.id);
  await page.waitForFunction(seconds => {
    const audio = document.querySelector("audio");
    return audio?.readyState >= 1 && audio.paused && Math.abs(audio.currentTime - seconds) < 0.01;
  }, copiedNote.time);
  const { checkSelectedNoteComparison } = require("./check-note-comparison.cjs");
  const comparison = await checkSelectedNoteComparison(page, {
    source: middle, latest: copy.versions[0], note: copiedNote, sourceHash: hashes[1], latestHash: hashes[0],
  });
  console.log("Private note comparison passed both source hashes, first playback cues, draft and focused return.", comparison);
  const source = copy.versions.at(-1);
  await savedLook.press("Enter");
  const backToGallery = link(page, "Back to gallery");
  const artworkReturn = new URL(await backToGallery.getAttribute("href"), origin);
  assert.equal(artworkReturn.searchParams.get("returnRecipe"), source.visualizers[0].id);
  assert.equal(artworkReturn.searchParams.get("view"), "review");
  assert.equal(artworkReturn.searchParams.get("track"), copy.id);
  await page.goBack();
  await savedLook.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), middle.id);
  await savedLook.press("Enter");
  await backToGallery.press("Enter");
  await savedLook.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), source.id);

  // Exercise the account-owned transfer through the same editor as the guest,
  // then read the persisted records through the authenticated API.
  await savedLook.press("Enter");
  await link(page, "Use look on current mix").press("Enter");
  await link(page, "Back to original look").waitFor();
  const latest = copy.versions[0];
  await page.waitForFunction(id => {
    const audio = document.querySelector("audio");
    return audio?.readyState >= 1 && audio.paused && new URL(audio.currentSrc).pathname === "/api/audio/" + id;
  }, latest.id);
  assert.equal(digest(await checkedBody(page, origin + "/api/audio/" + latest.id)), hashes[0]);
  await tool(page,"Export");await page.getByLabel("Visualizer name").fill("Revised attack study");
  await tool(page,"Clip");await hookStart.fill("0.75");
  await hookStart.press("Enter");
  const compare = button(page, "Compare hook");
  const pair = page.getByRole("dialog", { name: "Compare hook" });
  audioPaths.length = 0;
  page.on("request", trackAudio);
  await compare.press("Enter");
  await pair.getByRole("button", { name: /Original/ }).press("Enter");
  assert.ok(!audioPaths.includes("/api/audio/" + source.id), "Choosing a paused source downloaded private audio");
  await button(pair, "Play comparison").press("Enter");
  for (const [id, hash, switchSide] of [[source.id, hashes.at(-1), false], [latest.id, hashes[0], true]]) {
    if (switchSide) await pair.getByRole("button", { name: /Revised/ }).press("Enter");
    await page.waitForFunction(id => {
      const audio = document.querySelector("dialog audio");
      return audio?.readyState >= 2 && !audio.paused &&
        new URL(audio.currentSrc).pathname === "/api/audio/" + id && audio.currentTime >= 0.74;
    }, id);
    const url = await pair.locator("audio").evaluate(audio => audio.currentSrc);
    assert.equal(digest(await checkedBody(page, url)), hash);
    assert.equal(await page.locator(".visualizer-studio > audio").evaluate(audio => audio.paused), true);
  }
  await button(pair, "Back to editing").press("Enter");
  await compare.and(page.locator(":focus")).waitFor();
  page.off("request", trackAudio);
  assert.equal(Number(await hookStart.inputValue()), 0.75);
  await tool(page,"Export");assert.equal(await page.getByLabel("Visualizer name").inputValue(), "Revised attack study");
  await button(page, "Save visualizer").press("Enter");
  await page.waitForURL(url => url.pathname === "/visualizer/" + latest.id && url.searchParams.has("recipe"));
  const persisted = await (await page.request.get(origin + "/api/tracks/" + copy.id)).json();
  const transferred = persisted.versions.find(v => v.id === latest.id).visualizers;
  assert.equal(transferred.length, 1);
  const result = transferred[0], original = source.visualizers[0];
  assert.equal(result.version_id, latest.id);
  assert.equal(result.start, 0.75);
  assert.equal(result.id, new URL(page.url()).searchParams.get("recipe"));
  assert.notEqual(result.id, original.id);
  assert.deepEqual(result.settings, original.settings);
  assert.deepEqual(persisted.versions.find(v => v.id === source.id).visualizers, source.visualizers);
  assert.equal(persisted.share_token, null);
  await backToGallery.press("Enter");
  await savedLook.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("mix"), source.id);
}

async function checkProjectReplies(owner, href) {
  const listener = await owner.context().browser().newPage({ viewport: { width: 390, height: 844 } });
  try {
    await listener.goto(href);
    const thread = listener.locator(".comment").filter({ hasText: "Whole track check" });
    const original = owner.locator(".posted").filter({ hasText: "Whole track check" });
    await button(thread, "Reply").click();
    await listener.getByLabel("Reply as", { exact: true }).fill("Listener");
    await listener.locator(".reply-form textarea").fill("How about a quieter intro?");
    await button(listener, "Post reply").click();
    const request = original.locator(".reply-row").filter({ hasText: "How about a quieter intro?" });
    await button(request, "Reply").click();
    await owner.locator(".reply-form textarea").fill("Try the latest fade.");
    await button(owner, "Post reply").click();
    await thread.getByText("Try the latest fade.", { exact: true }).waitFor();
    await listener.reload();
    await thread.getByText("Try the latest fade.", { exact: true }).waitFor();
    assert.equal(await thread.locator(".reply-row").count(), 2);
    assert.equal(await thread.locator(".reply-to").innerText(), "to Listener");
    assert.equal(await thread.locator(".timestamp").innerText(), "Whole track");
    const saved = await listener.request.get(new URL("/api/shared/" + new URL(href).pathname.split("/").pop(), href).href);
    const version = (await saved.json()).versions.find(mix => mix.id === new URL(href).searchParams.get("mix"));
    const whole = version.comments.find(c => c.body === "[Whole track] Whole track check");
    assert.equal(whole.replies.length, 2);
    assert.equal(whole.replies[1].reply_to, whole.replies[0].id);
    assert.equal(whole.replies[1].time, 0);
    console.log("Shared listener reply, producer follow-up, polling and reload passed.");
  } finally {
    await listener.close();
  }
}

// Simulate a blocked clipboard followed by a successful retry without using the OS clipboard.
async function checkCopyFeedback(page, url) {
  await page.evaluate(() => {
    let blocked = true;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        async writeText(value) {
          if (blocked) {
            blocked = false;
            throw new Error("Clipboard blocked");
          }
          window.copiedUrl = value;
        },
      },
    });
  });
  await button(page, "Copy link").click();
  const fallback = page.getByRole("alert").filter({ hasText: "Link selected" });
  await fallback.waitFor();
  assert.ok(await page.getByLabel("Share link", { exact: true }).evaluate(el =>
    el === document.activeElement && el.selectionStart === 0 && el.selectionEnd === el.value.length));
  await button(page, "Copy link").click();
  await button(page, "Copied").waitFor();
  await fallback.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => window.copiedUrl), url);
  await page.evaluate(() => {
    delete navigator.clipboard;
    delete window.copiedUrl;
  });
}

async function checkSelectedVersion(owner, origin, email) {
  const library=await (await owner.request.get(origin+"/api/library")).json();
  const track=library.find(t=>t.versions.length>1);
  const [mix,other]=track.versions;
  const listener=await owner.context().browser().newPage({viewport:{width:375,height:812}});
  const password=randomBytes(16).toString("hex");
  const create=async params=>{
    const response=await owner.request.post(origin+"/api/rooms",{data:{
      ids:[mix.id],role:"reviewer",days:1,title:"Session",slug:"session",email:"",password,...params
    }});
    assert.equal(response.status(),200);
    const summary=await response.json();
    assert(!summary.digest&&!summary.proof&&!summary.owner&&!summary.salt);
    return origin+"/api/rooms/"+summary.key;
  };
  const path=await create({});
  try {
    assert.equal((await listener.request.get(path)).status(),423);
    await listener.goto(path.replace("/api/rooms/","/hear/")+"/session");
    await listener.getByLabel("Link passphrase").fill(password);
    await button(listener,"Unlock").click();
    await listener.locator("audio").waitFor();
    const status=url=>listener.evaluate(async url=>(await fetch(url)).status,url);
    assert.equal(await status(path),200);
    assert.equal(await status(path+"/audio/"+other.id),404);
    assert.equal(await status(path+"/download/"+mix.id),403);
    assert.equal(await status(path+"/comments/"+other.id),404);
    const manifest=await listener.evaluate(async url=>(await fetch(url)).json(),path);
    assert.deepEqual(manifest.tracks.map(v=>v.id),[mix.id]);
    assert.equal((await owner.request.delete(path)).status(),200);
    assert.equal(await status(path+"/audio/"+mix.id),404);
    const invite=await create({password:"",role:"engineer",email});
    assert.equal(await status(invite),401);
    assert.equal((await owner.request.get(invite+"/download/"+mix.id)).status(),200);
    assert.equal((await owner.request.delete(invite)).status(),200);
    console.log("Scoped versions, passphrase, invite, downloads and revocation passed.");
  } finally { await listener.close(); }
}

async function checkLinkSettings(page) {
  const urls = [];
  for (const title of ["Share project", "Share track"]) {
    await button(page, title).click();
    await button(page, "Create link for anyone with it").click();
    urls.push(await page.getByLabel("Share link", { exact: true }).inputValue());
    await link(page, "Manage all links →").waitFor();
    await button(page, "Close dialog").click();
  }
  await page.getByRole("button", { name: /^Account menu for/ }).click();
  await page.getByRole("menuitem", { name: "Link sharing" }).click();
  await page.getByRole("heading", { name: "Link sharing" }).waitFor();
  const track = page.getByRole("article", { name: /^Track · / });
  const project = page.getByRole("article", { name: /^Project · / });
  await track.getByText("Also shared by project").waitFor();
  await button(track, "Manage").click();
  assert.equal(await link(track, "Open link ↗").getAttribute("href"), urls[1]);
  const permission = track.getByLabel("Allow downloads");
  const allowed = await permission.isChecked();
  await permission.click();
  await track.getByText("Permissions saved.").waitFor();
  await page.reload();
  await button(track, "Manage").click();
  assert.equal(await permission.isChecked(), !allowed);
  await button(track, "Turn off link").click();
  await track.getByText(/still play through the project link/).waitFor();
  await button(track, "Confirm turn off").click();
  await track.waitFor({state: "hidden"});
  await button(project, "Manage").click();
  assert.equal(await link(project, "Open link ↗").getAttribute("href"), urls[0]);
  await button(project, "Turn off link").click();
  await button(project, "Confirm turn off").click();
  await page.getByText("No active general links", { exact: true }).waitFor();
  console.log("Account link settings, overlapping access, permissions and independent revocation passed.");
}

// With the local app and local Supabase running, pass the app origin and browser name.
// A hosted smoke runner can import checkGuestCopy and supply its own disposable account.
async function runLocal(origin, engine) {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isLocal = url => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  assert.ok(supabase && isLocal(supabase) && isLocal(origin), "Use a loopback app and Supabase for this runner");
  const { createClient } = require("@supabase/supabase-js");
  const { chromium, firefox, webkit } = require("playwright-core");
  const db = createClient(supabase, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = "qa-copy-" + randomUUID() + "@example.invalid";
  const password = randomBytes(24).toString("base64url");
  const browser = await ({ chromium, firefox, webkit })[engine].launch();
  let user;
  try {
    const created = await db.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { display_name: "QA Producer", onboarding_status: "pending" },
    });
    assert.ifError(created.error);
    user = created.data.user;
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await checkGuestCopy(page, origin, async login => {
      await login.getByLabel("Email", { exact: true }).fill(email);
      await login.getByLabel("Password", { exact: true }).fill(password);
      await button(login, "Sign in").click();
      return email;
    });
    // Exercise the default account entry, in the disposable local stack only.
    await page.goto(origin + "/");
    await button(page,"+ New project").click();
    await page.getByLabel("Project name").fill("Session check");
    await button(page,"Create project").click();
    await button(page,"Add existing track").click();
    await page.getByRole("dialog").getByRole("button").last().click();
    await page.locator(".room-row .row-title").first().click();
    await button(page,"Make a visualizer").waitFor();
    await button(page,"Whole track").click();
    await page.getByLabel("Leave a comment").fill("Whole track check");
    await button(page,"Post comment").click();
    await page.getByText("Whole track check",{exact:true}).waitFor();
    await page.reload();
    await page.getByRole("button",{name:/Session check/}).click();
    await page.locator(".room-row .row-title").first().click();
    await page.getByText("Whole track check",{exact:true}).waitFor();
    for(const [control,route] of [["Share project","/listen/"],["Share track","/share/"]]){
      await button(page,control).click();
      await button(page,"Create link for anyone with it").click();
      const url=await page.getByLabel("Share link",{exact:true}).inputValue();
      assert.ok(new URL(url).pathname.startsWith(route));
      await checkCopyFeedback(page, url);
      if (control === "Share project") await button(page, "Copy link").waitFor({ timeout: 5000 });
      if (control === "Share track") {
        const permission=page.getByRole("checkbox",{name:"Allow downloads"});
        const initial=await permission.isChecked();
        await permission.click();
        await page.getByText("Permissions updated.",{exact:true}).waitFor();
        assert.equal(await permission.isChecked(),!initial);
        await page.getByLabel("Where playback starts").selectOption("moment");
        assert.ok(await button(page, "Copy link").isVisible(), "Copied state persisted on a different link");
        const pinned = new URL(await page.getByLabel("Share link",{exact:true}).inputValue());
        assert.ok(pinned.searchParams.has("mix") && pinned.searchParams.has("at"));
        await page.getByLabel("Where playback starts").selectOption("version");
        const selected = new URL(await page.getByLabel("Share link",{exact:true}).inputValue());
        assert.equal(selected.searchParams.get("mix"),pinned.searchParams.get("mix"));
        assert.ok(!selected.searchParams.has("at"));
        await page.getByLabel("Where playback starts").selectOption("latest");
        assert.equal(await page.getByLabel("Share link",{exact:true}).inputValue(),url);
        await button(page,"Close dialog").click();
        await checkProjectReplies(page, selected.href);
        await button(page,"Share track").click();
      }
      await button(page,"Turn off link").click();
      await button(page,"Confirm turn off").click();
      await page.getByText("Link turned off.",{exact:true}).waitFor();
      await button(page,"Close dialog").click();
    }
    await checkLinkSettings(page);
    await checkSelectedVersion(page,origin,email);
    console.log("Private account project, persistent whole-track comment, track/project link creation and revocation passed.");
    console.log("Guest copy passed across consent, retry, revision history, privacy and sharing.");
  } finally {
    await browser.close();
    if (user) {
      try {
        const bucket = db.storage.from("afterbounce-audio");
        const objects = await bucket.list(user.id);
        assert.ifError(objects.error);
        const keys = objects.data.map(file => user.id + "/" + file.name);
        if (keys.length) assert.ifError((await bucket.remove(keys)).error);
      } finally {
        assert.ifError((await db.auth.admin.deleteUser(user.id)).error);
      }
    }
  }
}

module.exports = { addNote, checkGuestCopy, guestRecord, seedGuest };

if (require.main === module) {
  runLocal(process.argv[2] || "http://127.0.0.1:3259", process.argv[3] || "chromium").catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
