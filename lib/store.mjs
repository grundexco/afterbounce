import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

export const DATA_DIR =
  process.env.AFTERBOUNCE_DATA_DIR ||
  path.join(homedir(), "Library/Application Support/Afterbounce");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
mkdirSync(MEDIA_DIR, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(DATA_DIR, "library.sqlite"));
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS tracks (id TEXT PRIMARY KEY, title TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', current_version_id TEXT, share_token TEXT UNIQUE, downloads INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, track_id TEXT NOT NULL REFERENCES tracks(id), label TEXT NOT NULL, filename TEXT NOT NULL, media_key TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, duration REAL NOT NULL, bpm REAL, musical_key TEXT NOT NULL DEFAULT '', peaks TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, version_id TEXT NOT NULL REFERENCES versions(id), author TEXT NOT NULL, body TEXT NOT NULL, time REAL NOT NULL, resolved INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visualizers (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES versions(id),
  name TEXT NOT NULL,
  start REAL NOT NULL CHECK(start >= 0),
  end REAL NOT NULL CHECK(end > start),
  settings TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1)
);
CREATE INDEX IF NOT EXISTS visualizers_version ON visualizers(version_id);
CREATE TRIGGER IF NOT EXISTS visualizers_immutable_source
BEFORE UPDATE OF version_id ON visualizers
WHEN NEW.version_id != OLD.version_id
BEGIN SELECT RAISE(ABORT, 'A visualizer cannot change its source mix.'); END;`);

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const now = () => new Date().toISOString();
function clean(value, max = 200) {
  return String(value || "")
    .trim()
    .slice(0, max);
}
function requireTrack(id) {
  const t = db.prepare("SELECT * FROM tracks WHERE id=?").get(id);
  if (!t) throw new AppError("Track not found.", 404);
  return t;
}
export function versionById(id) {
  const v = db.prepare("SELECT * FROM versions WHERE id=?").get(id);
  if (!v) throw new AppError("Mix not found.", 404);
  return v;
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function library() {
  return db
    .prepare("SELECT id FROM tracks ORDER BY created_at DESC, rowid DESC")
    .all()
    .map((t) => getTrack(t.id));
}
export function getTrack(id) {
  const t = requireTrack(id);
  const versions = db
    .prepare(
      "SELECT * FROM versions WHERE track_id=? ORDER BY created_at DESC, rowid DESC",
    )
    .all(id)
    .map((v) => {
      const { media_key, ...safe } = v;
      return {
        ...safe,
        peaks: JSON.parse(v.peaks),
        comments: db
          .prepare(
            "SELECT * FROM comments WHERE version_id=? ORDER BY time,created_at",
          )
          .all(v.id),
        visualizers: listVisualizers(v.id),
      };
    });
  return { ...t, downloads: !!t.downloads, versions };
}
export function getShared(token) {
  const t = db.prepare("SELECT id FROM tracks WHERE share_token=?").get(token);
  if (!t) throw new AppError("This listening link is unavailable.", 404);
  const track = getTrack(t.id);
  delete track.share_token;
  for (const version of track.versions) delete version.visualizers;
  return track;
}
export function checkSharedVersion(token, id) {
  const track = getShared(token);
  if (!track.versions.some((v) => v.id === id))
    throw new AppError("Mix not available through this link.", 404);
  return track;
}

// Audio bytes are immutable and live outside the source tree. A revision never overwrites them.
export function inspectAudio(bytes, filename) {
  if (bytes.length === 0 || bytes.length > 50 * 1024 * 1024)
    throw new AppError("Choose an audio file between 1 byte and 50 MB.");
  const ext = path.extname(filename).toLowerCase();
  const mimes = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".flac": "audio/flac",
    ".ogg": "audio/ogg",
  };
  if (!mimes[ext]) throw new AppError("Use MP3, WAV, M4A, FLAC, or OGG audio.");
  const media_key = createHash("sha256").update(bytes).digest("hex") + ext;
  const dest = path.join(MEDIA_DIR, media_key);
  if (!existsSync(dest)) writeFileSync(dest, bytes, { mode: 0o600 });
  let info;
  // These tools are installed on the Mac; they are not JavaScript bundle assets.
  try {
    info = JSON.parse(
      execFileSync(
        /* turbopackIgnore: true */ process.env.AFTERBOUNCE_FFPROBE ||
          "ffprobe",
        ["-v", "error", "-show_format", "-show_streams", "-of", "json", dest],
        {
          timeout: 15000,
          maxBuffer: 1024 * 1024,
          stdio: ["ignore", "pipe", "pipe"],
        },
      ),
    );
  } catch {
    throw new AppError(
      "This file could not be read as audio. Try a different export.",
    );
  }
  const duration = Number(info.format.duration);
  if (
    !info.streams.some((s) => s.codec_type === "audio") ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 600
  )
    throw new AppError("Choose a playable audio file up to 10 minutes long.");
  let pcm;
  try {
    pcm = execFileSync(
      /* turbopackIgnore: true */ process.env.AFTERBOUNCE_FFMPEG || "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        dest,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "1000",
        "-f",
        "f32le",
        "pipe:1",
      ],
      {
        timeout: 30000,
        maxBuffer: 4 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  } catch {
    throw new AppError("Could not prepare this audio waveform.");
  }
  const count = Math.floor(pcm.length / 4),
    peaks = [];
  for (let b = 0; b < 160; b++) {
    let peak = 0;
    for (
      let i = Math.floor((b * count) / 160);
      i < Math.floor(((b + 1) * count) / 160);
      i++
    )
      peak = Math.max(peak, Math.abs(pcm.readFloatLE(i * 4)));
    peaks.push(peak);
  }
  const max = Math.max(...peaks, 0.001);
  return {
    media_key,
    mime: mimes[ext],
    size: bytes.length,
    duration,
    peaks: peaks.map((p) => Math.round((p / max) * 1000) / 1000),
  };
}
function musical(fields) {
  const bpm =
    fields.bpm === "" || fields.bpm == null ? null : Number(fields.bpm);
  if (bpm !== null && (!Number.isFinite(bpm) || bpm < 20 || bpm > 300))
    throw new AppError("Tempo must be between 20 and 300 BPM.");
  return { bpm, key: clean(fields.musical_key, 16) };
}
export function addAudio({
  bytes,
  filename,
  title,
  trackId,
  label,
  bpm,
  musical_key,
  tags,
}) {
  if (trackId) requireTrack(trackId);
  const meta = musical({ bpm, musical_key });
  if (!trackId && !clean(title)) throw new AppError("Give your track a title.");
  const audio = inspectAudio(bytes, filename);
  return transaction(() => {
    const id = trackId || randomUUID(),
      versionId = randomUUID(),
      stamp = now();
    if (!trackId)
      db.prepare(
        "INSERT INTO tracks(id,title,tags,created_at) VALUES(?,?,?,?)",
      ).run(id, clean(title), clean(tags, 300), stamp);
    const n =
      db.prepare("SELECT count(*) AS n FROM versions WHERE track_id=?").get(id)
        .n + 1;
    db.prepare("INSERT INTO versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(
      versionId,
      id,
      clean(label, 100) || `Mix ${n}`,
      clean(filename, 250),
      audio.media_key,
      audio.mime,
      audio.size,
      audio.duration,
      meta.bpm,
      meta.key,
      JSON.stringify(audio.peaks),
      stamp,
    );
    db.prepare("UPDATE tracks SET current_version_id=? WHERE id=?").run(
      versionId,
      id,
    );
    return getTrack(id);
  });
}
export function editTrack(id, fields) {
  const t = requireTrack(id),
    title = clean(fields.title ?? t.title);
  if (!title) throw new AppError("Give your track a title.");
  db.prepare("UPDATE tracks SET title=?,tags=?,downloads=? WHERE id=?").run(
    title,
    clean(fields.tags ?? t.tags, 300),
    fields.downloads === undefined ? t.downloads : fields.downloads ? 1 : 0,
    id,
  );
  return getTrack(id);
}
export function editVersion(id, fields) {
  versionById(id);
  const m = musical(fields);
  db.prepare("UPDATE versions SET bpm=?,musical_key=? WHERE id=?").run(
    m.bpm,
    m.key,
    id,
  );
}
export function shareTrack(id, enabled = true) {
  requireTrack(id);
  if (enabled) {
    db.prepare(
      "UPDATE tracks SET share_token=COALESCE(share_token,?) WHERE id=?",
    ).run(randomBytes(24).toString("hex"), id);
  } else db.prepare("UPDATE tracks SET share_token=NULL WHERE id=?").run(id);
  return getTrack(id);
}
export function commentOnVersion(id, { author, body, time }) {
  const v = versionById(id),
    a = clean(author, 60),
    b = clean(body, 2000),
    t = Number(time);
  if (!a || !b) throw new AppError("Add your name and a note.");
  if (!Number.isFinite(t) || t < 0 || t > v.duration)
    throw new AppError("Choose a time within this mix.");
  const comment = {
    id: randomUUID(),
    version_id: id,
    author: a,
    body: b,
    time: t,
    resolved: 0,
    created_at: now(),
  };
  db.prepare("INSERT INTO comments VALUES(?,?,?,?,?,?,?)").run(
    ...Object.values(comment),
  );
  return comment;
}
export function resolveComment(id, resolved) {
  if (!db.prepare("SELECT id FROM comments WHERE id=?").get(id))
    throw new AppError("Note not found.", 404);
  db.prepare("UPDATE comments SET resolved=? WHERE id=?").run(
    resolved ? 1 : 0,
    id,
  );
}

function readVisualizer(row) {
  return { ...row, settings: JSON.parse(row.settings) };
}

export function visualizerById(id) {
  const row = db.prepare("SELECT * FROM visualizers WHERE id=?").get(id);
  if (!row) throw new AppError("Visualizer not found.", 404);
  return readVisualizer(row);
}

export function listVisualizers(versionId) {
  versionById(versionId);
  return db
    .prepare(
      "SELECT * FROM visualizers WHERE version_id=? ORDER BY updated_at DESC, rowid DESC",
    )
    .all(versionId)
    .map(readVisualizer);
}

function visualizerText(value, label, max, required = false) {
  if (typeof value !== "string" || value.length > max)
    throw new AppError(`${label} must be text up to ${max} characters.`);
  const text = value.trim();
  if (required && !text) throw new AppError(`Add a ${label.toLowerCase()}.`);
  return text;
}

function validateVisualizer(version, fields) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw new AppError("Provide visualizer settings.");
  if (fields.version_id !== undefined && fields.version_id !== version.id)
    throw new AppError("A visualizer stays attached to its original mix.");
  const { start, end, settings } = fields;
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end > version.duration ||
    end - start + 1e-9 < Math.min(0.5, version.duration) ||
    end - start > 600
  )
    throw new AppError(
      "Choose a hook within this mix, at least half a second long (or the whole mix if shorter).",
    );
  if (!settings || typeof settings !== "object" || Array.isArray(settings))
    throw new AppError("Provide visualizer settings.");
  const choices = {
    style: ["orbit", "ribbon", "bars"],
    palette: ["sage", "ember", "ice", "mono"],
    aspect: ["9:16", "1:1", "16:9"],
  };
  for (const [key, values] of Object.entries(choices))
    if (!values.includes(settings[key]))
      throw new AppError(`Choose a supported visualizer ${key}.`);
  if (
    typeof settings.intensity !== "number" ||
    !Number.isFinite(settings.intensity) ||
    settings.intensity < 0 ||
    settings.intensity > 1
  )
    throw new AppError("Motion intensity must be between 0 and 1.");
  if (typeof settings.showTitle !== "boolean")
    throw new AppError("Choose whether to display the title.");
  return {
    name: visualizerText(fields.name, "Visualizer name", 80, true),
    start,
    end,
    settings: {
      style: settings.style,
      palette: settings.palette,
      aspect: settings.aspect,
      intensity: settings.intensity,
      title: visualizerText(settings.title, "Title", 80),
      subtitle: visualizerText(settings.subtitle, "Subtitle", 100),
      showTitle: settings.showTitle,
    },
  };
}

export function createVisualizer(versionId, fields) {
  const values = validateVisualizer(versionById(versionId), fields);
  const id = randomUUID(),
    stamp = now();
  db.prepare(
    "INSERT INTO visualizers(id,version_id,name,start,end,settings,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,1)",
  ).run(
    id,
    versionId,
    values.name,
    values.start,
    values.end,
    JSON.stringify(values.settings),
    stamp,
    stamp,
  );
  return visualizerById(id);
}

export function updateVisualizer(id, fields) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw new AppError("Provide visualizer settings.");
  return transaction(() => {
    const current = visualizerById(id);
    if (
      !Number.isSafeInteger(fields.revision) ||
      fields.revision !== current.revision
    )
      throw new AppError(
        "This visualizer changed in another window. Reopen it before saving again.",
        409,
      );
    if (
      fields.version_id !== undefined &&
      fields.version_id !== current.version_id
    )
      throw new AppError("A visualizer stays attached to its original mix.");
    if (
      fields.settings !== undefined &&
      (!fields.settings ||
        typeof fields.settings !== "object" ||
        Array.isArray(fields.settings))
    )
      throw new AppError("Provide visualizer settings.");
    const values = validateVisualizer(versionById(current.version_id), {
      ...current,
      ...fields,
      settings: { ...current.settings, ...fields.settings },
    });
    db.prepare(
      "UPDATE visualizers SET name=?,start=?,end=?,settings=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?",
    ).run(
      values.name,
      values.start,
      values.end,
      JSON.stringify(values.settings),
      now(),
      id,
      current.revision,
    );
    return visualizerById(id);
  });
}
