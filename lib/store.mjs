import { linkDirectory, linkChange, linkChanged } from "./link-directory.mjs";
import { storedComment, threadComments } from "./comment-threads.mjs";
import { projectShareFields } from "./project-share.mjs";
import { checkProjectOrder, projectOrderFields } from "./project-order.mjs";
import { AppError, validateVisualizer } from "./recipe-validation.mjs";
import { addressedCommentId, approvalFields, commentPermission, changeNote, versionPatch } from "./hosted-validation.mjs";
export { AppError };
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
db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON");
try {
  db.exec("PRAGMA journal_mode=WAL");
} catch (error) {
  // Two first opens can contend while changing journal mode. Both journal modes support atomic saves.
  if (error.errcode !== 5) throw error; // SQLITE_BUSY
}
db.exec(`
CREATE TABLE IF NOT EXISTS tracks (id TEXT PRIMARY KEY, title TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', current_version_id TEXT, share_token TEXT UNIQUE, downloads INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80), created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS project_shares (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  share_token TEXT UNIQUE,
  share_revision INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS project_tracks (track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS project_members ON project_tracks(project_id);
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

// Serialize migrations when two local servers open the same older library.
transaction(() => {
  const hasPositions = db.prepare(
    "SELECT 1 FROM pragma_table_info('project_tracks') WHERE name='position'",
  ).get();
  if (!hasPositions) {
    db.exec(`ALTER TABLE project_tracks ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
      WITH ranked AS MATERIALIZED (
        SELECT p.track_id, ROW_NUMBER() OVER (
          PARTITION BY p.project_id ORDER BY t.created_at DESC, t.rowid DESC
        ) AS position
        FROM project_tracks p JOIN tracks t ON t.id=p.track_id
      )
      UPDATE project_tracks AS p SET position=ranked.position
      FROM ranked WHERE ranked.track_id=p.track_id;
      CREATE INDEX project_listening_order ON project_tracks(project_id,position);`);
  }
  const trackColumns = db.prepare("SELECT name FROM pragma_table_info('tracks')").all();
  if (!trackColumns.some((column) => column.name === "allow_comments"))
    db.exec("ALTER TABLE tracks ADD COLUMN allow_comments INTEGER NOT NULL DEFAULT 1 CHECK(allow_comments IN (0,1))");
  if (!trackColumns.some((column) => column.name === "approved_version_id"))
    db.exec("ALTER TABLE tracks ADD COLUMN approved_version_id TEXT REFERENCES versions(id) ON DELETE SET NULL");
  const columns = db.prepare("SELECT name FROM pragma_table_info('versions')").all();
  if (!columns.some((c) => c.name === "change_note"))
    db.exec(
      "ALTER TABLE versions ADD COLUMN change_note TEXT NOT NULL DEFAULT '' CHECK(length(change_note) <= 500)",
    );
  if (!columns.some((c) => c.name === "addressed_comment_id"))
    db.exec("ALTER TABLE versions ADD COLUMN addressed_comment_id TEXT REFERENCES comments(id)");
});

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

export function listProjects() {
  const rows = db
    .prepare(`SELECT p.id,p.name,s.share_token,coalesce(s.share_revision,0) AS share_revision
      FROM projects p LEFT JOIN project_shares s ON s.project_id=p.id ORDER BY p.created_at,p.name,p.id`)
    .all();
  const byId = new Map(rows.map((row) => [row.id, { ...row, track_ids: [] }]));
  for (const row of db
    .prepare("SELECT project_id,track_id FROM project_tracks ORDER BY project_id,position")
    .iterate())
    byId.get(row.project_id).track_ids.push(row.track_id);
  return [...byId.values()];
}

export function listLinks() {
  const tracks = db.prepare(`SELECT t.id,t.title,t.share_token,t.allow_comments,t.downloads,t.created_at,
    v.label AS mix,(SELECT count(*) FROM versions WHERE track_id=t.id) AS versions
    FROM tracks t LEFT JOIN versions v ON v.id=t.current_version_id`).all();
  return linkDirectory(listProjects(), tracks);
}

export function updateLink(id, fields) {
  const change = linkChange(fields);
  return transaction(() => {
    if (requireTrack(id).share_token !== fields.token) throw linkChanged();
    if (change.share_token === null) shareTrack(id, false);
    else editTrack(id, change);
    return { ok: true };
  });
}

export function setProjectShare(projectId, fields) {
  const { enabled, expected_revision } = projectShareFields(fields);
  return transaction(() => {
    const current = db.prepare(`SELECT s.share_token,coalesce(s.share_revision,0) AS share_revision
      FROM projects p LEFT JOIN project_shares s ON s.project_id=p.id WHERE p.id=?`).get(projectId);
    if (!current) throw new AppError("Project not found.", 404);
    const same = Boolean(current.share_token) === enabled;
    if (expected_revision !== current.share_revision && !(same && expected_revision === current.share_revision - 1))
      throw new AppError("This project link changed. Check its current status and try again.", 409);
    if (same) return { ...current };
    const next = { share_token: enabled ? randomUUID() : null, share_revision: current.share_revision + 1 };
    db.prepare(`INSERT INTO project_shares(project_id,share_token,share_revision) VALUES(?,?,?)
      ON CONFLICT(project_id) DO UPDATE SET share_token=excluded.share_token, share_revision=excluded.share_revision`)
      .run(projectId, next.share_token, next.share_revision);
    return next;
  });
}

export function getSharedProject(token) {
  const rows = db.prepare(`SELECT p.name,t.id,t.title,v.id AS version_id,v.label,v.duration,v.peaks
    FROM project_shares s JOIN projects p ON p.id=s.project_id
    LEFT JOIN project_tracks m ON m.project_id=p.id
    LEFT JOIN tracks t ON t.id=m.track_id LEFT JOIN versions v ON v.id=t.current_version_id AND v.track_id=t.id
    WHERE s.share_token=? ORDER BY m.position`).all(token);
  if (!rows.length) throw new AppError("Project listening link unavailable.", 404);
  const tracks = rows.filter(row => row.version_id).map(({ name, peaks, ...track }) => ({ ...track, peaks: JSON.parse(peaks) }));
  return { name: rows[0].name, tracks };
}

export function sharedProjectAudio(token, versionId) {
  const audio = db.prepare(`SELECT v.media_key,v.mime FROM project_shares s
    JOIN project_tracks m ON m.project_id=s.project_id JOIN tracks t ON t.id=m.track_id
    JOIN versions v ON v.id=t.current_version_id AND v.track_id=t.id
    WHERE s.share_token=? AND v.id=?`).get(token, versionId);
  if (!audio) throw new AppError("Project recording unavailable.", 404);
  return audio;
}

export function saveProject(name, id) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80)
    throw new AppError("Give the project a name of up to 80 characters.");
  name = name.trim();
  if (id) {
    const change = db
      .prepare("UPDATE projects SET name=? WHERE id=?")
      .run(name, id);
    if (!change.changes) throw new AppError("Project not found.", 404);
  } else {
    id = randomUUID();
    db.prepare("INSERT INTO projects VALUES(?,?,?)").run(id, name, now());
  }
  return { id, name };
}

export function fileTrack(projectId, trackId, remove = false) {
  requireTrack(trackId);
  if (!db.prepare("SELECT 1 FROM projects WHERE id=?").get(projectId))
    throw new AppError("Project not found.", 404);
  if (remove)
    db.prepare(
      "DELETE FROM project_tracks WHERE project_id=? AND track_id=?",
    ).run(projectId, trackId);
  else
    db.prepare(
      `INSERT INTO project_tracks(track_id,project_id,position)
       SELECT ?,?,coalesce(max(position),0)+1 FROM project_tracks WHERE project_id=?
       ON CONFLICT(track_id) DO UPDATE SET project_id=excluded.project_id,position=excluded.position
       WHERE project_tracks.project_id<>excluded.project_id`,
    ).run(trackId, projectId, projectId);
  return { ok: true };
}

export function setProjectOrder(projectId, fields) {
  const order = projectOrderFields(fields);
  return transaction(() => {
    if (!db.prepare("SELECT 1 FROM projects WHERE id=?").get(projectId))
      throw new AppError("Project not found.", 404);
    const current = db.prepare("SELECT track_id FROM project_tracks WHERE project_id=? ORDER BY position")
      .all(projectId).map((row) => row.track_id);
    checkProjectOrder(current, order);
    const assign = db.prepare("UPDATE project_tracks SET position=? WHERE project_id=? AND track_id=?");
    order.track_ids.forEach((id, i) => assign.run(i + 1, projectId, id));
    return { track_ids: order.track_ids };
  });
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
        comments: threadComments(commentRows(v.id)),
        visualizers: listVisualizers(v.id),
      };
    });
  return { ...t, allow_comments: !!t.allow_comments, downloads: !!t.downloads, versions };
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
  projectId,
  label,
  bpm,
  musical_key,
  change_note,
  addressed_comment_id,
  tags,
}) {
  if (trackId) requireTrack(trackId);
  const meta = musical({ bpm, musical_key });
  const handoff = changeNote(change_note);
  const addressed = addressedCommentId(addressed_comment_id);
  if (addressed) {
    const source = db.prepare(
      "SELECT 1 FROM comments c JOIN versions v ON v.id=c.version_id WHERE c.id=? AND v.track_id=?",
    ).get(addressed, trackId || null);
    if (!source) throw new AppError("Choose feedback from an existing mix of this track.");
  }
  if (!trackId && !clean(title)) throw new AppError("Give your track a title.");
  if (
    !trackId &&
    projectId &&
    !db.prepare("SELECT 1 FROM projects WHERE id=?").get(projectId)
  )
    throw new AppError("Project not found.", 404);
  const audio = inspectAudio(bytes, filename);
  return transaction(() => {
    const id = trackId || randomUUID(),
      versionId = randomUUID(),
      stamp = now();
    if (!trackId)
      db.prepare(
        "INSERT INTO tracks(id,title,tags,created_at) VALUES(?,?,?,?)",
      ).run(id, clean(title), clean(tags, 300), stamp);
    if (!trackId && projectId) fileTrack(projectId, id);
    const n =
      db.prepare("SELECT count(*) AS n FROM versions WHERE track_id=?").get(id)
        .n + 1;
    db.prepare(
      "INSERT INTO versions(id,track_id,label,filename,media_key,mime,size,duration,bpm,musical_key,peaks,created_at,change_note,addressed_comment_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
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
      handoff,
      addressed,
    );
    db.prepare("UPDATE tracks SET current_version_id=? WHERE id=?").run(
      versionId,
      id,
    );
    return getTrack(id);
  });
}
export function editTrack(id, fields) {
  requireTrack(id);
  const title = fields.title == null ? null : clean(fields.title);
  if (title === "") throw new AppError("Give your track a title.");
  db.prepare(`UPDATE tracks SET title=coalesce(?,title), tags=coalesce(?,tags),
    downloads=coalesce(?,downloads), allow_comments=coalesce(?,allow_comments) WHERE id=?`).run(
    title,
    fields.tags == null ? null : clean(fields.tags, 300),
    fields.downloads === undefined ? null : Number(Boolean(fields.downloads)),
    fields.allow_comments === undefined ? null : Number(commentPermission(fields.allow_comments)),
    id,
  );
  return getTrack(id);
}
export function editVersion(id, fields) {
  transaction(() => {
    const current = versionById(id);
    const updated = { ...current, ...versionPatch(fields, current) };
    db.prepare(
      "UPDATE versions SET bpm=?,musical_key=?,change_note=? WHERE id=?",
    ).run(updated.bpm, updated.musical_key, updated.change_note, id);
  });
}
export function setApproval(trackId, fields) {
  const { version_id, expected_version_id } = approvalFields(fields);
  return transaction(() => {
    const track = requireTrack(trackId);
    if (version_id !== null && !db.prepare(
      "SELECT 1 FROM versions WHERE id=? AND track_id=?",
    ).get(version_id, trackId))
      throw new AppError("Choose a mix from this track.");
    if (track.approved_version_id !== version_id) {
      if (track.approved_version_id !== expected_version_id)
        throw new AppError("The approved mix changed. Review the latest approval and try again.", 409);
      db.prepare("UPDATE tracks SET approved_version_id=? WHERE id=?").run(version_id, trackId);
    }
    return { approved_version_id: version_id };
  });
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
export function commentThroughLink(token, fields) {
  return transaction(() => {
    const track = db.prepare(`SELECT t.allow_comments FROM tracks t JOIN versions v ON v.track_id=t.id
      WHERE t.share_token=? AND v.id=?`).get(token, fields.version_id ?? null);
    if (!track) throw new AppError("Mix not available through this link.", 404);
    if (!track.allow_comments) throw new AppError("This link is listen-only.", 403);
    return commentOnVersion(fields.version_id, fields);
  });
}
function commentRows(id) {
  return db.prepare("SELECT * FROM comments WHERE version_id=? ORDER BY time,created_at,rowid").all(id);
}
export function versionComments(id) {
  versionById(id);
  return threadComments(commentRows(id));
}
export function commentOnVersion(id, fields) {
  const v = versionById(id);
  const note = storedComment(fields, fields.reply_to == null ? [] : commentRows(id));
  if (note.time > v.duration)
    throw new AppError("Choose a time within this mix.");
  const comment = {
    id: randomUUID(),
    version_id: id,
    author: note.author,
    body: note.body,
    time: note.time,
    resolved: 0,
    created_at: now(),
  };
  db.prepare("INSERT INTO comments VALUES(?,?,?,?,?,?,?)").run(
    ...Object.values(comment),
  );
  return fields.reply_to == null ? comment : { id: comment.id };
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
