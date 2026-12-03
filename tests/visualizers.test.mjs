import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const testDirectory = mkdtempSync(
  path.join(tmpdir(), "afterbounce-visualizer-test-"),
);
process.env.AFTERBOUNCE_DATA_DIR = testDirectory;
const store = await import("../lib/store.mjs");
const { GET, POST, PATCH } = await import("../app/api/[...path]/route.js");
after(() => rmSync(testDirectory, { recursive: true, force: true }));

function wav(frequency = 440, duration = 2) {
  const rate = 8000,
    samples = Math.round(rate * duration);
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    bytes.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * frequency * i) / rate) * 9000),
      44 + i * 2,
    );
  return bytes;
}

const make = (title = "Visualizer test", duration = 2) =>
  store.addAudio({
    title,
    bytes: wav(440, duration),
    filename: "original.wav",
    label: "Original mix",
  });
const settings = () => ({
  style: "orbit",
  palette: "sage",
  aspect: "9:16",
  intensity: 0.65,
  title: "A hook worth keeping",
  subtitle: "Afterbounce",
  showTitle: true,
});
const fields = () => ({
  name: "First hook",
  start: 0.5,
  end: 1.5,
  settings: settings(),
});
const context = (p) => ({ params: Promise.resolve({ path: p.split("/") }) });
const request = (p, options = {}) =>
  new Request("http://localhost:3250/api/" + p, {
    ...options,
    headers: { host: "localhost:3250", ...options.headers },
  });

test("saved visualizer reopens on its exact mix after a revision and a process restart", async () => {
  const track = make(),
    original = track.current_version_id;
  const sourceKey = store.versionById(original).media_key;
  const saved = store.createVisualizer(original, fields());
  const revised = store.addAudio({
    trackId: track.id,
    bytes: wav(880),
    filename: "revision.wav",
    label: "New mix",
  });
  assert.notEqual(revised.current_version_id, original);
  const sourcePath = "versions/" + original + "/track";
  const source = await GET(request(sourcePath), context(sourcePath));
  assert.equal(source.status, 200);
  assert.deepEqual(await source.json(), revised);
  assert.deepEqual(
    revised.versions.find((v) => v.id === original).visualizers,
    [saved],
  );
  assert.deepEqual(
    revised.versions.find((v) => v.id === revised.current_version_id)
      .visualizers,
    [],
  );
  const moduleUrl = new URL("../lib/store.mjs", import.meta.url).href;
  const restarted = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
    const store = await import(${JSON.stringify(moduleUrl)});
    const recipe = store.visualizerById(${JSON.stringify(saved.id)});
    console.log(JSON.stringify({recipe, sourceKey: store.versionById(recipe.version_id).media_key}));
  `,
      ],
      {
        env: { ...process.env, AFTERBOUNCE_DATA_DIR: testDirectory },
        encoding: "utf8",
      },
    ),
  );
  assert.deepEqual(restarted.recipe, saved);
  assert.equal(restarted.sourceKey, sourceKey);
});

test("abstract looks retain their original audio, hook and appearance after a revision", () => {
  const track = make();
  const source = track.current_version_id;
  const styles = ["bloom", "phase", "halation", "slitscan", "filings", "soapfilm", "cymatics", "dyefront", "phosphor"];
  const looks = styles.map(style => store.createVisualizer(source, {
    ...fields(), settings: { ...settings(), style, palette: "ember", edgeToEdge: true },
  }));
  const revised = store.addAudio({ trackId: track.id, label: "Revised mix",
    bytes: wav(880, 2), filename: "revised.wav" });
  assert.notEqual(revised.current_version_id, source);
  for (const look of looks) assert.deepEqual(store.visualizerById(look.id), look);
  assert.deepEqual(looks.map(look => look.settings.style), styles);
  assert.ok(looks.every(look => look.version_id === source && look.start === 0.5 && look.end === 1.5));
});

test("updates preserve source identity and reject stale concurrent saves", () => {
  const track = make(),
    other = make("Other track");
  const saved = store.createVisualizer(track.current_version_id, fields());
  const changed = store.updateVisualizer(saved.id, {
    revision: saved.revision,
    name: "Second hook",
    start: 0,
    settings: { palette: "ember" },
  });
  assert.equal(changed.revision, 2);
  assert.equal(changed.created_at, saved.created_at);
  assert.equal(changed.settings.style, "orbit");
  assert.equal(changed.settings.palette, "ember");
  assert.equal(changed.version_id, saved.version_id);
  assert.throws(
    () =>
      store.updateVisualizer(saved.id, { revision: 1, name: "Stale editor" }),
    (error) => error.status === 409,
  );
  assert.throws(
    () =>
      store.updateVisualizer(saved.id, {
        revision: 2,
        version_id: other.current_version_id,
      }),
    /original mix/,
  );
  assert.deepEqual(store.visualizerById(saved.id), changed);
  const database = new DatabaseSync(path.join(testDirectory, "library.sqlite"));
  try {
    assert.throws(
      () =>
        database
          .prepare("UPDATE visualizers SET version_id=? WHERE id=?")
          .run(other.current_version_id, saved.id),
      /source mix/,
    );
  } finally {
    database.close();
  }
});

test("hook ranges and settings reject invalid values without changing existing recipes", () => {
  const versionId = make().current_version_id;
  const saved = store.createVisualizer(versionId, fields());
  const invalid = [
    { start: -0.1 },
    { end: 2.1 },
    { start: 1.5, end: 1.5 },
    { start: 1.4, end: 1.5 },
    { start: NaN },
    { end: Infinity },
    { start: null },
    { end: "1.5" },
    { name: " " },
    { name: "x".repeat(81) },
    { settings: null },
    { settings: [] },
    ...[
      { style: "unknown" },
      { palette: "neon" },
      { aspect: "4:3" },
      { intensity: -0.1 },
      { intensity: 1.1 },
      { intensity: NaN },
      { intensity: "0.5" },
      { title: "x".repeat(81) },
      { subtitle: "x".repeat(101) },
      { showTitle: "true" },
      { edgeToEdge: "true" },
    ].map((partial) => ({ settings: { ...settings(), ...partial } })),
  ];
  for (const patch of invalid) {
    assert.throws(
      () => store.updateVisualizer(saved.id, { ...patch, revision: 1 }),
      undefined,
      JSON.stringify(patch),
    );
    assert.deepEqual(store.visualizerById(saved.id), saved);
  }
  assert.equal(store.listVisualizers(versionId).length, 1);
  const shortVersion = make("Short mix", 0.25).current_version_id;
  assert.equal(
    store.createVisualizer(shortVersion, { ...fields(), start: 0, end: 0.25 })
      .end,
    0.25,
  );
});

test("API creates, lists, reads, and updates recipes but shared track responses omit them", async () => {
  const track = store.shareTrack(make().id),
    p = "versions/" + track.current_version_id + "/visualizers";
  const created = await POST(
    request(p, { method: "POST", body: JSON.stringify(fields()) }),
    context(p),
  );
  assert.equal(created.status, 200);
  const saved = await created.json();
  const list = await GET(request(p), context(p));
  assert.deepEqual(await list.json(), [saved]);
  const detailPath = "visualizers/" + saved.id;
  const detail = await GET(request(detailPath), context(detailPath));
  assert.deepEqual(await detail.json(), saved);
  const update = await PATCH(
    request(detailPath, {
      method: "PATCH",
      body: JSON.stringify({ revision: 1, end: 2 }),
    }),
    context(detailPath),
  );
  assert.equal(update.status, 200);
  assert.equal((await update.json()).revision, 2);
  const stale = await PATCH(
    request(detailPath, {
      method: "PATCH",
      body: JSON.stringify({ revision: 1, end: 1.7 }),
    }),
    context(detailPath),
  );
  assert.equal(stale.status, 409);
  const shared = store.getShared(track.share_token);
  assert.equal("visualizers" in shared.versions[0], false);
  const missing = await GET(
    request("visualizers/missing"),
    context("visualizers/missing"),
  );
  assert.equal(missing.status, 404);
  const unknownMix = await POST(
    request("versions/missing/visualizers", {
      method: "POST",
      body: JSON.stringify(fields()),
    }),
    context("versions/missing/visualizers"),
  );
  assert.equal(unknownMix.status, 404);
});
test("fractional audio duration presets can be saved including sub-half-second mixes", async () => {
  const { presetHook, resizeHook } = await import("../lib/hook-range.js");
  for (const duration of [2.000625, 0.300125]) {
    const track = make("Fractional fixture", duration),
      version = store.versionById(track.current_version_id);
    const range = presetHook(0, 15, version.duration);
    const result = store.createVisualizer(version.id, {
      ...fields(),
      ...range,
    });
    assert.equal(result.end, version.duration);
    const trimmed = resizeHook(range, "end", 999, version.duration);
    assert.doesNotThrow(() =>
      store.updateVisualizer(result.id, {
        ...trimmed,
        revision: result.revision,
      }),
    );
  }
});
