import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { editHostedVersion, setHostedApproval, setHostedProjectOrder, listHostedProjects } from "../lib/hosted-api.mjs";
import { audioFile, uploadMetadata, versionPatch } from "../lib/hosted-validation.mjs";
import { GET, POST, PUT } from "../app/api/[...path]/route.js";

const id = "00000000-0000-4000-8000-000000000001";
const query = (path, method = "GET", data) => {
  const req = new Request(`https://studio.example/api/${path}`, {
    method,
    headers: { host: "studio.example", "content-type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  const handler = { GET, POST, PUT }[method];
  return handler(req, {
    params: Promise.resolve({ path: path.split("?")[0].split("/") }),
  });
};

test("hosted storage metadata accepts canonical audio and validates a decoded waveform", () => {
  const metadata = {
    filename: "TEST.WAV",
    size: 12,
    duration: 2.000625,
    peaks: Array(160).fill(0.42),
    title: "A",
    bpm: "135",
  };
  assert.equal(uploadMetadata(metadata).change_note, "");
  assert.equal(uploadMetadata(metadata).addressed_comment_id, null);
  assert.equal(uploadMetadata(metadata).mime, "audio/wav");
  assert.equal(uploadMetadata(metadata).duration, 2.000625);
  assert.throws(() => uploadMetadata({ ...metadata, peaks: [0.1] }));
  assert.throws(() => uploadMetadata({ ...metadata, duration: 601 }));
  assert.throws(() => audioFile({ ...metadata, size: 52428801 }));
});

test("revision metadata accepts one optional note reference and keeps it immutable after upload", () => {
  const source = "A0000000-0000-4000-8000-000000000001";
  const metadata = {
    filename: "mix.wav", size: 32, duration: 2, peaks: Array(160).fill(0.2), trackId: id,
  };
  const fields = (value) => uploadMetadata({ ...metadata, addressed_comment_id: value });
  assert.equal(fields(source).addressed_comment_id, source.toLowerCase());
  for (const blank of ["", null, undefined]) assert.equal(fields(blank).addressed_comment_id, null);
  for (const invalid of [true, [source], {}, "bad"]) assert.throws(() => fields(invalid), { status: 400 });
  assert.throws(() => uploadMetadata({ ...metadata, trackId: null, title: "First mix", addressed_comment_id: source }), { status: 400 });
  assert.throws(() => versionPatch({ addressed_comment_id: source }), { status: 400 });
  assert.deepEqual(versionPatch({ bpm: 90, addressed_comment_id: source }), { bpm: 90 });
});

test("mix note edits validate text without replacing other version details", () => {
  const limit = "a".repeat(500);
  assert.deepEqual(versionPatch({ change_note: "  " + limit + "\n" }), { change_note: limit });
  assert.deepEqual(versionPatch({ change_note: "" }), { change_note: "" });
  assert.deepEqual(versionPatch({ bpm: 90 }), { bpm: 90 });
  assert.throws(() => versionPatch({ change_note: limit + "x" }), /500/);
  assert.throws(() => versionPatch({ change_note: {} }), /plain text/);
});

test("hosted API fails closed without platform credentials, without initializing a local library", async (t) => {
  t.mock.method(console, "error", () => {});
  process.env.AFTERBOUNCE_MODE = "hosted";
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await query("library");
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /configuration/);
});

test("hosted handoff updates compare the saved note and keep ownership checks on conflicts", async () => {
  const owner = "00000000-0000-4000-8000-000000000002";
  const outsider = "00000000-0000-4000-8000-000000000003";
  const missing = "00000000-0000-4000-8000-000000000004";
  const saved = { change_note: "", bpm: 90 };
  const calls = [];
  const db = createClient("https://example.invalid", "fixture", {
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const params = new URL(request.url).searchParams;
        const expected = params.get("change_note");
        const owned = params.get("owner_id") === "eq." + owner && params.get("id") === "eq." + id;
        const matches = owned && (expected === null || expected === "eq." + saved.change_note);
        calls.push({ method: request.method, expected });
        if (matches && request.method === "PATCH")
          Object.assign(saved, await request.json());
        return Response.json(matches ? [{ id }] : []);
      },
    },
  });
  const edit = (fields) => editHostedVersion(db, owner, id, fields);
  const first = 'Hook, "A" + B & C\nSecond line.';
  await edit({ change_note: first, expected_change_note: "" });
  await assert.rejects(edit({ change_note: "Stale", expected_change_note: "", bpm: 75 }), { status: 409 });
  assert.deepEqual(saved, { change_note: first, bpm: 90 });
  assert.deepEqual(calls, [
    { method: "PATCH", expected: "eq." },
    { method: "PATCH", expected: "eq." },
    { method: "GET", expected: null },
  ]);
  await edit({ change_note: "", expected_change_note: first });
  await edit({ change_note: "Older client" });
  await edit({ bpm: 100, expected_change_note: "stale" });
  assert.deepEqual(saved, { change_note: "Older client", bpm: 100 });
  const fields = { change_note: "Draft", expected_change_note: "Older client" };
  await assert.rejects(editHostedVersion(db, outsider, id, fields), { status: 404 });
  await assert.rejects(editHostedVersion(db, owner, missing, fields), { status: 404 });
  await assert.rejects(editHostedVersion(db, outsider, id, { change_note: "Draft" }), { status: 404 });
  assert.equal(saved.change_note, "Older client");
});

test("listening links check download permission before requesting a signed URL and keep guest reads scoped", async (t) => {
  process.env.AFTERBOUNCE_MODE = "hosted";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:65431";
  process.env.SUPABASE_SECRET_KEY = "fake-server-only-test-key";
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url || input);
    calls.push(url);
    if (url.pathname === "/rest/v1/ab_versions")
      return Response.json([
        {
          media_key: "test/object.wav",
          filename: "mix.wav",
          track: { downloads: false },
        },
      ]);
    if (url.pathname === "/rest/v1/ab_tracks")
      return Response.json([{ id, title: "Test", allow_comments: false, approval: { approved_version_id: id }, versions: [
        { created_at: "2026-12-02", comments: [], feedback: { comment_id: id } },
        { created_at: "2026-12-01", comments: [], feedback: null },
      ] }]);
    if (url.pathname === "/rest/v1/rpc/ab_guest_note")
      return Response.json({ code: "AB007", message: "This link is listen-only" }, { status: 400 });
    throw new Error("Unexpected remote request");
  });
  let response = await query(`audio/${id}?share=${id}&download=1`);
  assert.equal(response.status, 403);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get("track.share_token"), `eq.${id}`);
  response = await query(`shared/${id}`);
  assert.equal(response.status, 200);
  assert.equal(calls[1].searchParams.get("share_token"), `eq.${id}`);
  assert.match(calls[1].searchParams.get("select"), /,change_note,/);
  assert.match(calls[1].searchParams.get("select"), /feedback:ab_revision_feedback\(comment_id\)/);
  assert.match(calls[1].searchParams.get("select"), /approval:ab_track_approvals\(approved_version_id\)/);
  const shared = await response.json();
  assert.match(calls[1].searchParams.get("select"), /(?:^|,)allow_comments(?:,|$)/);
  assert.equal(shared.allow_comments, false);
  assert.equal(shared.approved_version_id, id);
  assert.ok(!Object.hasOwn(shared, "approval"));
  const { versions } = shared;
  assert.equal(versions[0].addressed_comment_id, id);
  assert.equal(versions[1].addressed_comment_id, null);
  assert.ok(!Object.hasOwn(versions[0], "feedback"));
  assert.doesNotMatch(
    calls[1].searchParams.get("select"),
    /owner_id,|media_key|visualizers|share_token/,
  );
  const denied = await query(`shared/${id}/approval`, "PUT", { version_id: id, expected_version_id: null });
  assert.equal(denied.status, 404);
  assert.equal(calls.length, 2);
  const readOnly = await query(`shared/${id}/comments`, "POST", { version_id: id, time: 0, author: "Guest", body: "First note" });
  assert.equal(readOnly.status, 403);
  assert.match((await readOnly.json()).error, /listen-only/);
});

test("approval writes use the current producer and map database outcomes to an exact-mix result", async () => {
  const owner = "00000000-0000-4000-8000-000000000002";
  const track = "00000000-0000-4000-8000-000000000003";
  let rpcResult = { data: id, error: null };
  const calls = [];
  const db = { rpc(name, fields) { calls.push({ name, fields }); return rpcResult; } };
  const set = (version_id, expected_version_id) => setHostedApproval(db, owner, track, { version_id, expected_version_id });
  assert.deepEqual(await set(id, null), { approved_version_id: id });
  assert.deepEqual(calls, [{ name: "ab_set_approval", fields: { account: owner, track, desired_mix: id, expected_mix: null } }]);
  rpcResult = { data: null, error: null };
  assert.deepEqual(await set(null, id), { approved_version_id: null });
  for (const [code, status] of [["AB002", 409], ["AB003", 400], ["P0002", 404]]) {
    rpcResult = { error: { code } };
    await assert.rejects(set(null, id), { status });
  }
});

test("project ordering sends an owner-scoped full sequence and distinguishes stale saves", async () => {
  const owner = "00000000-0000-4000-8000-000000000002";
  const project = "00000000-0000-4000-8000-000000000003";
  const next = "00000000-0000-4000-8000-000000000004";
  const fields = { expected_track_ids: [id, next], track_ids: [next, id] };
  const calls = [];
  let response = { data: fields.track_ids };
  const db = { rpc(name, args) { calls.push([name, args]); return response; } };
  assert.deepEqual(await setHostedProjectOrder(db, owner, project, fields), { track_ids: [next, id] });
  assert.deepEqual(calls, [["ab_reorder_project", { account: owner, project, expected: [id, next], desired: [next, id] }]]);
  await assert.rejects(setHostedProjectOrder(db, owner, project, { ...fields, track_ids: [next, next] }), { status: 400 });
  assert.equal(calls.length, 1);
  for (const [code, status] of [["AB004", 409], ["AB005", 400], ["P0002", 404]]) {
    response = { error: { code } };
    await assert.rejects(setHostedProjectOrder(db, owner, project, fields), { status });
  }
});

test("hosted project lists retain the whole sequence and continue beyond the first REST page", async () => {
  const projects = Array.from({ length: 1001 }, (_, i) => ({
    id: String(i).padStart(4, "0"), name: "Project " + i, track_ids: [], created_at: "2026-12-01",
  }));
  projects[0].track_ids = projects.map(p => p.id).reverse();
  const cursors = [];
  const db = createClient("https://db.example", "test", { global: {
    fetch: async url => {
      const params = new URL(url).searchParams;
      assert.equal(params.get("owner_id"), "eq." + id);
      assert.equal(params.get("order"), "id.asc");
      const last = params.get("id")?.slice(3);
      cursors.push(last);
      return Response.json(projects.filter(p => !last || p.id > last).slice(0, Number(params.get("limit"))));
    },
  }});
  const result = await listHostedProjects(db, id);
  assert.deepEqual(cursors, [undefined, "0499", "0999"]);
  assert.equal(result.length, 1001);
  assert.deepEqual(result[0].track_ids, projects[0].track_ids);
});

test("project listening validates the exact mix before issuing a short-lived playback URL", async (t) => {
  process.env.AFTERBOUNCE_MODE = "hosted";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:65431";
  process.env.SUPABASE_SECRET_KEY = "fake-server-only-test-key";
  const token = "00000000-0000-4000-8000-000000000002";
  const other = "00000000-0000-4000-8000-000000000003";
  const signed = [];
  const manifest = { name: "Listening order", tracks: [] };
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    const payload = await request.json();
    if (path === "/rest/v1/rpc/ab_project_manifest")
      return Response.json(payload.token === token ? manifest : null);
    if (path === "/rest/v1/rpc/ab_project_audio_key")
      return Response.json(payload.token === token && payload.mix === id ? "fixture/mix.wav" : null);
    if (path === "/storage/v1/object/sign/afterbounce-audio/fixture/mix.wav") {
      signed.push(payload);
      return Response.json({ signedURL: "/object/sign/afterbounce-audio/fixture/mix.wav?token=temporary" });
    }
    throw new Error("Unexpected hosted request");
  });
  const path = "shared-projects/" + token;
  const visible = await query(path);
  assert.equal(visible.status, 200);
  assert.deepEqual(await visible.json(), manifest);
  assert.match(visible.headers.get("cache-control"), /no-store/);
  assert.equal((await query("shared-projects/" + other)).status, 404);
  assert.equal((await query(path + "/audio/" + other)).status, 404);
  assert.equal((await query(path + "/audio/" + id + "?download")).status, 403);
  assert.equal((await query(path + "/comments", "POST", {})).status, 404);
  assert.deepEqual(signed, []);
  const playback = await query(path + "/audio/" + id);
  assert.equal(playback.status, 307);
  assert.equal(playback.headers.get("referrer-policy"), "no-referrer");
  assert.match(playback.headers.get("cache-control"), /no-store/);
  assert.ok(new URL(playback.headers.get("location")).searchParams.has("token"));
  assert.deepEqual(signed, [{ expiresIn: 60 }]);
});

test("hosted project link mutations require an explicit enable setting and known revision", async () => {
  const { setHostedProjectShare } = await import("../lib/hosted-api.mjs");
  const owner = "00000000-0000-4000-8000-000000000004";
  let calls = 0;
  const db = { rpc(name, args) {
    assert.equal(name, "ab_set_project_share");
    assert.deepEqual([args.account, args.project, args.enabled], [owner, id, true]);
    calls++;
    return args.expected === 0
      ? { data: { share_token: id, share_revision: 1 } }
      : { error: { code: "AB006" } };
  } };
  for (const bad of [{}, {enabled: true}, {enabled: 1, expected_revision: 0},
    {enabled: true, expected_revision: -1}, {enabled: true, expected_revision: 0.5}])
    await assert.rejects(setHostedProjectShare(db, owner, id, bad), { status: 400 });
  assert.equal(calls, 0);
  assert.deepEqual(await setHostedProjectShare(db, owner, id, {enabled: true, expected_revision: 0}),
    { share_token: id, share_revision: 1 });
  await assert.rejects(setHostedProjectShare(db, owner, id, {enabled: true, expected_revision: 5}), { status: 409 });
});

test("hosted replies use token-scoped parent lookup, inherited times and the permission-checked guest insert", async (t) => {
  process.env.AFTERBOUNCE_MODE = "hosted";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:65431";
  process.env.SUPABASE_SECRET_KEY = "fake-server-only-test-key";
  const token = "00000000-0000-4000-8000-000000000002";
  const parent = "00000000-0000-4000-8000-000000000003";
  const reply = "00000000-0000-4000-8000-000000000004";
  const root = {
    id: parent,
    version_id: id,
    body: "Try here",
    time: 1.25,
    author: "Producer",
    created_at: "2026-12-02",
  };
  let allow = true,
    revoked = false,
    inserts = 0;
  const rows = [root];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input.url || input);
    if (url.pathname === "/rest/v1/ab_versions") {
      assert.equal(url.searchParams.get("track.share_token"), "eq." + token);
      assert.equal(url.searchParams.get("id"), "eq." + id);
      assert.match(url.searchParams.get("select"), /!inner\(allow_comments\)/);
      return Response.json(
        revoked ? [] : [{ track: { allow_comments: allow }, comments: rows }],
      );
    }
    if (url.pathname === "/rest/v1/rpc/ab_guest_note") {
      const value = JSON.parse(options.body);
      assert.equal(value.token, token);
      assert.equal(value.mix, id);
      assert.equal(value.at_seconds, root.time);
      rows.unshift({
        ...root,
        id: reply,
        author: value.guest,
        body: value.note,
        created_at: "2026-12-03",
      });
      inserts++;
      return Response.json(reply);
    }
    assert.equal(url.pathname, "/rest/v1/ab_tracks");
    return Response.json([{ versions: [{ id, comments: rows }] }]);
  });
  const send = (target = parent) =>
    query("shared/" + token + "/comments", "POST", {
      version_id: id,
      author: "Listener",
      body: "Nice change",
      time: 17,
      reply_to: target,
    });
  assert.equal((await send()).status, 200);
  const track = await (await query("shared/" + token)).json();
  assert.equal(track.versions[0].comments.length, 1);
  assert.equal(track.versions[0].comments[0].replies[0].body, "Nice change");
  assert.equal((await send(token)).status, 404);
  allow = false;
  assert.equal((await send()).status, 403);
  revoked = true;
  assert.equal((await send()).status, 404);
  assert.equal(inserts, 1);
});
