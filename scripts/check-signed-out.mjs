import assert from "node:assert/strict";

const origin = new URL(process.argv[2] || "http://127.0.0.1:3259");
const mixId = "00000000-0000-4000-8000-000000000000";

async function get(path, expected = 200) {
  const response = await fetch(new URL(path, origin), { redirect: "manual" });
  assert.equal(response.status, expected, path + " returned " + response.status);
  return response;
}

async function markup(path, expected = 200) {
  const html = await (await get(path, expected)).text();
  const page = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const footers = page.match(/<footer\b[^>]*>.*?<\/footer>/gs) || [];
  assert.equal(footers.filter(text => text.includes("Made for MIS325.")).length, 1, path + " needs one course credit");
  return page;
}

async function redirectTo(path, destination) {
  const response = await get(path, 307);
  const location = response.headers.get("location");
  assert.ok(location, path + " is missing its redirect");
  assert.equal(new URL(location, origin).href, new URL(destination, origin).href);
  await response.body?.cancel();
}

for (const path of [
  "/features", "/pricing", "/about", "/privacy", "/cookies", "/terms", "/contact", "/enter",
  "/demo/listen", "/try/visualizer/demo", "/lab",
  "/welcome/concepts/press-sheet", "/welcome/concepts/control-room", "/welcome/concepts/after-hours",
]) await markup(path);
await markup("/missing-page", 404);

const login = await markup("/login");
const form = login.match(/<form\b[^>]*>[\s\S]*?<\/form>/i)?.[0] || "";
assert.match(form, /<input\b[^>]*type="password"/i);
for (const [input] of form.matchAll(/<input\b[^>]*>/gi)) {
  assert.match(input, /\bdisabled\b/i, "Wait for the form before accepting input");
}
assert.match(form, /^<form\b[^>]*method="post"/i);
assert.match(form, /<button\b[^>]*\bdisabled\b[^>]*>Sign in<\/button>/i);

const confirmation = await markup("/auth/confirm");
assert.match(confirmation, /<h1[^>]*>Confirm your email<\/h1>/i);
assert.match(confirmation, /<button\b[^>]*\bdisabled\b[^>]*>Confirm and open workspace<\/button>/i);
assert.match(await markup("/login?mode=resend"), /Send confirmation link<\/button>/i);

const recovery = await markup("/auth/recover");
assert.match(recovery, /<h1[^>]*>Reset your password<\/h1>/i);
assert.match(recovery, /<button\b[^>]*\bdisabled\b[^>]*>Continue to new password<\/button>/i);
assert.match(await markup("/login?mode=recover"), /Send reset link<\/button>/i);
const invalidRecovery = await get("/auth/callback?flow=recovery", 303);
assert.equal(invalidRecovery.headers.get("location"), "/login?mode=recover&error=link");
await invalidRecovery.body?.cancel();

for (const path of ["/", "/welcome"]) {
  const home = await markup(path);
  assert.match(home, /<h1[^>]*>Every version,/);
  assert.match(home, /href="\/demo\/listen"/);
  assert.match(home, /href="\/login"/);
  assert.match(home, /<button\b(?=[^>]*\bdisabled\b)(?=[^>]*aria-label="Play sample")[^>]*>/);
  assert.doesNotMatch(home, /Add tracks<\/button>/);
  assert.match(home, /Made for MIS325/);
  assert.match(home, /href="\/try\/projects"/);
}
// Links may carry an unlisted recording. The response must keep its URL
// out of referrers and tell search engines to skip it before the app loads.
for (const kind of ["share", "listen"]) {
  const html = await (await get("/" + kind + "/" + mixId)).text();
  assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
  assert.match(html, /<meta name="referrer" content="no-referrer"/);
}
const library = await markup("/try");
assert.match(library, /<button\b[^>]*>Guest library<\/button>/i);
const sample = await markup("/demo/workspace");
assert.match(sample, /Demo library/);
assert.doesNotMatch(sample, /Add tracks<\/button>/);
if (process.env.AFTERBOUNCE_DEMO_LINK) {
  const [token, firstMix] = process.env.AFTERBOUNCE_DEMO_LINK.split("/");
  await redirectTo("/demo/studio?next=%2Fsettings", `/share/${token}?mix=${firstMix}`);
}
for (const [path, heading] of [
  ["/profile?guest=1", "Profile"],
  ["/settings/account?guest=1", "Account"],
  ["/settings/links", "Link sharing"],
  ["/settings/links?guest=1", "Link sharing"],
  ["/settings/appearance?guest=1", "Appearance"],
  ["/settings/subscription?guest=1", "Subscription"],
]) {
  const title = new RegExp("<h1[^>]*>" + heading + "</h1>", "i");
  assert.ok(title.test(await markup(path)), path + " must show " + heading);
}

await redirectTo("/demo", "/try");
await redirectTo("/account", "/settings/account");
await redirectTo("/settings?guest=1", "/settings/account?guest=1");
await redirectTo("/onboarding", "/login?next=%2F");
const privateStudio = "/visualizer/" + mixId;
await redirectTo(privateStudio, "/login?next=" + encodeURIComponent(privateStudio));
assert.ok((await markup("/try" + privateStudio)).includes("Guest visualizer"), "Guest studio must be available");

for (const path of ["/api/library", "/api/projects", "/api/links", "/api/rooms"]) {
  const response = await get(path, 401);
  assert.equal(typeof (await response.json()).error, "string", path);
}
for (const mix of ["original", "revision"]) {
  const response = await get("/demo/audio/" + mix);
  assert.equal(response.headers.get("content-type")?.split(";")[0], "audio/wav");
  assert.match(response.headers.get("cache-control") || "", /private|no-store/, "A full WAV must not mask later range probes in a shared cache");
  const wav = Buffer.from(await response.arrayBuffer());
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.ok(wav.length > 44, "The demo mix must include audio frames");
  const probe=await fetch(new URL("/demo/audio/"+mix,origin),{ headers: {Range: "bytes=0-1"} });
  assert.equal(probe.status,206);
  assert.equal(probe.headers.get("content-range"), "bytes 0-1/"+wav.length);
  assert.deepEqual(Buffer.from(await probe.arrayBuffer()),wav.subarray(0,2));
}

console.log("Passed signed-out entry, guest settings and studio, redirects, private library boundaries, and demo audio.");
