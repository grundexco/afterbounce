import { threadComments } from "../lib/comment-threads.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyDestination, guestCopySnapshot } from "../lib/guest-copy-server.mjs";
import { copyHostedGuestTrack, hostedGuestCopyStatus } from "../lib/hosted-api.mjs";

const owner = randomUUID(), secondOwner = randomUUID(), trackId = randomUUID();
const moment = "2026-12-01T01:23:45.000Z";
function fixture() {
  const mix = () => ({ id: randomUUID(), track_id: trackId, label: "Mix", filename: "original.wav",
    duration: 5, size: 12, mime: "audio/wav", bpm: 98, musical_key: "Fm", peaks: Array(160).fill(0),
    created_at: moment, visualizers: [], comments: [] });
  const first = mix(), latest = mix();
  const note = { id: randomUUID(), version_id: first.id, body: "Tune the kick", author: "Listener",
    time: 2, resolved: true, created_at: moment };
  first.comments.push(note);
  first.visualizers.push({ id: randomUUID(), version_id: first.id, name: "Chorus", start: 1, end: 4,
    revision: 3, created_at: moment, updated_at: moment,
    settings: { style: "bars", aspect: "9:16", palette: "sage", intensity: 0.6, showTitle: true,
      title: "Title", subtitle: "Subtitle" } });
  latest.change_note = "Retuned the kick";
  latest.addressed_comment_id = note.id;
  return { id: trackId, title: "Demo", tags: "warm", created_at: moment, versions: [latest, first],
    approved_version_id: first.id, current_version_id: latest.id, share_token: randomUUID(), downloads: true };
}

test("copy maps the entire private history to stable account-scoped IDs and retains guest order on equal timestamps", () => {
  const track = fixture(), snapshot = guestCopySnapshot(owner, track);
  assert.deepEqual(guestCopySnapshot(owner, structuredClone(track)), snapshot);
  assert.notEqual(guestCopySnapshot(secondOwner, track).id, snapshot.id);
  assert.equal(snapshot.share_token, undefined);
  assert.equal(snapshot.downloads, undefined);
  const [original, latest] = snapshot.versions;
  assert.deepEqual([original.history_order, latest.history_order], [0, 1]);
  assert.equal(original.created_at, latest.created_at);
  assert.notEqual(original.id, track.versions[1].id);
  assert.equal(snapshot.approved_version_id, original.id);
  assert.equal(latest.addressed_comment_id, original.comments[0].id);
  assert.equal(original.comments[0].resolved, true);
  assert.equal(original.visualizers[0].revision, 3);
  assert.equal(original.visualizers[0].end, 4);
  assert.equal(original.visualizers[0].settings.title, "Title");
  assert.equal(latest.change_note, "Retuned the kick");
  const ticket = copyDestination(owner, track.id, track.versions[0].id, track.versions[0]);
  assert.equal(ticket.path, owner + "/" + latest.id + ".wav");
  assert.equal(ticket.trackId, snapshot.id);
});

test("broken references or out-of-bounds data fail the whole snapshot", () => {
  for (const corrupt of [
    t => { t.versions[1].comments[0].time = 6; },
    t => { t.versions[1].visualizers[0].end = 50; },
    t => { t.versions[0].addressed_comment_id = randomUUID(); },
    t => { t.versions[1].comments[0].id = t.versions[1].id; },
    t => { t.approved_version_id = randomUUID(); },
    t => { t.current_version_id = t.versions[1].id; },
  ]) {
    const track = fixture();
    corrupt(track);
    assert.throws(() => guestCopySnapshot(owner, track));
  }
});

test("status checks the live account before reading and scopes both destination and source", async () => {
  const hostedId = randomUUID(), currentId = randomUUID();
  const filters = [];
  const query = {
    select() { return this; },
    eq(key, value) { filters.push([key, value]); return this; },
    maybeSingle() { return { data: { id: hostedId, current_version_id: currentId } }; },
  };
  const db = { from(name) { assert.equal(name, "ab_tracks"); return query; } };
  await assert.rejects(hostedGuestCopyStatus(db, owner, secondOwner, trackId), { status: 409 });
  assert.deepEqual(filters, []);
  const expected = { alreadyCopied: true, trackId: hostedId, versionId: currentId };
  assert.deepEqual(await hostedGuestCopyStatus(db, owner, owner, trackId), expected);
  assert.deepEqual(filters, [["owner_id", owner], ["guest_source_id", trackId]]);
  // Previously copied tracks with later guest edits produce no new tickets or writes.
  assert.deepEqual(await copyHostedGuestTrack(db, owner, "prepare", { accountId: owner, sourceTrackId: trackId }), expected);
  assert.deepEqual(await copyHostedGuestTrack(db, owner, "complete", { accountId: owner, track: { id: trackId } }), expected);
});

test("an incomplete transfer signs one immutable object and skips signing when its bytes have arrived", async () => {
  const track = fixture(), mix = track.versions[0];
  const request = { accountId: owner, sourceTrackId: track.id, sourceMixId: mix.id, filename: mix.filename, size: mix.size };
  const lookup = { select() { return this; }, eq() { return this; }, maybeSingle() { return { data: null }; } };
  let uploaded = false, signedCount = 0;
  const db = {
    from() { return lookup; },
    rpc(name, params) {
      assert.equal(name, "ab_guest_copy_has_audio");
      assert.equal(params.expected_size, mix.size);
      assert.equal(params.expected_mime, "audio/wav");
      assert.equal(params.account, owner);
      assert.match(params.object_key, new RegExp("^" + owner + "/[0-9a-f-]+\\.wav$"));
      return { data: uploaded };
    },
    storage: { from(name) {
      assert.equal(name, "afterbounce-audio");
      return { createSignedUploadUrl(path, options) {
        assert.equal(path.includes(mix.filename), false);
        assert.deepEqual(options, { upsert: false });
        signedCount++;
        return { data: { token: "private-upload-ticket" } };
      } };
    } },
  };
  const first = await copyHostedGuestTrack(db, owner, "prepare", request);
  assert.equal(first.token, "private-upload-ticket");
  assert.equal(first.alreadyUploaded, false);
  uploaded = true;
  const repeated = await copyHostedGuestTrack(db, owner, "prepare", request);
  assert.equal(repeated.path, first.path);
  assert.equal(repeated.alreadyUploaded, true);
  assert.equal(repeated.token, null);
  assert.equal(signedCount, 1);
});

test("copy remaps each reply target into the destination thread", () => {
  const track = fixture(),
    note = track.versions[1].comments[0];
  const a = {
    ...note,
    id: randomUUID(),
    reply_to: note.id,
    body: "Answer",
    resolved: false,
  };
  const b = {
    ...a,
    id: randomUUID(),
    reply_to: a.id,
    body: "Follow-up",
    created_at: "2026-12-03T01:23:45.000Z",
  };
  note.replies = [a, b];
  const rows = guestCopySnapshot(owner, track).versions[0].comments;
  const [root] = threadComments(rows);
  assert.equal(root.replies[0].reply_to, root.id);
  assert.notEqual(root.replies[0].id, a.id);
  assert.equal(root.replies[1].reply_to, root.replies[0].id);
  assert.equal(root.replies[1].body, b.body);
  b.reply_to = randomUUID();
  assert.throws(() => guestCopySnapshot(owner, track));
});
