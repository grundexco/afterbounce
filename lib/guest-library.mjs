import { AppError, validateVisualizer } from "./recipe-validation.mjs";
import {
  approvalFields,
  noteFields,
  txt,
  uploadMetadata,
  versionPatch,
} from "./hosted-validation.mjs";

// Metadata and audio are separate so opening the library never reads every recording.
let opening;
function openLibrary() {
  if (!globalThis.indexedDB)
    throw new AppError(
      "Browser storage is unavailable. Allow site storage to use the guest library.",
    );
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open("afterbounce-guest", 2);
      let blocked = false;
      request.onupgradeneeded = ({ oldVersion }) => {
        const db = request.result;
        if (oldVersion < 1) {
          db.createObjectStore("tracks", { keyPath: "id" });
          db.createObjectStore("projects", { keyPath: "id" });
          db.createObjectStore("audio");
          db.createObjectStore("owners");
        }
        if (oldVersion < 2) {
          request.transaction
            .objectStore("tracks")
            .createIndex("project", "project_id");
        }
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        blocked = true;
        reject(
          new AppError(
            "Close other Afterbounce tabs and reopen the guest library.",
          ),
        );
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          opening = undefined;
        };
        db.onclose = () => {
          opening = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}
function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction(stores, mode, run) {
  try {
    const db = await openLibrary();
    const tx = db.transaction(stores, mode);
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () =>
        reject(tx.error || new Error("The browser cancelled this save."));
    });
    const work = Promise.resolve()
      .then(() => run(tx))
      .catch((error) => {
        try {
          tx.abort();
        } catch {
          /* A storage failure may already have aborted it. */
        }
        throw error;
      });
    const [value] = await Promise.all([work, done]);
    return value;
  } catch (error) {
    if (error.name === "QuotaExceededError")
      throw new AppError(
        "This browser is out of space. Free up device storage or choose a smaller file.",
      );
    if (error.name === "SecurityError" || error.name === "UnknownError")
      throw new AppError(
        "The guest library could not open browser storage. Check this site's storage permissions.",
      );
    throw error;
  }
}
const stamp = () => new Date().toISOString();
const missing = () =>
  new AppError("This item isn’t in this browser’s guest library.", 404);
function normalizeTrack(track) {
  track.approved_version_id ??= null;
  for (const mix of track.versions) {
    mix.change_note ??= "";
    mix.addressed_comment_id ??= null;
  }
  return track;
}
async function read(tx, store, id) {
  const row = await result(tx.objectStore(store).get(id));
  if (!row) throw missing();
  return store === "tracks" ? normalizeTrack(row) : row;
}
async function sourceTrack(tx, childId) {
  return read(tx, "tracks", await read(tx, "owners", childId));
}
export async function guestAudio(versionId) {
  const audio = await transaction(["audio"], "readonly", (tx) =>
    read(tx, "audio", versionId),
  );
  // Existing libraries store Blobs. New records keep their bytes and MIME type.
  return audio instanceof Blob ? audio : new Blob([audio.bytes], { type: audio.type });
}

export async function storeGuestMix(file, fields, waveform) {
  const { duration, peaks } = waveform;
  const details = uploadMetadata({
    ...fields,
    filename: file.name,
    size: file.size,
    duration,
    peaks,
  });
  // File-backed Blobs can stall IndexedDB in WebKit's ephemeral storage.
  // Finish reading before opening the atomic track/audio transaction.
  const bytes = await file.arrayBuffer();
  return transaction(
    ["tracks", "audio", "owners", "projects"],
    "readwrite",
    async (tx) => {
      const now = stamp();
      const track = fields.trackId
        ? await read(tx, "tracks", fields.trackId)
        : {
            id: crypto.randomUUID(),
            title: details.title,
            tags: details.tags,
            versions: [],
            approved_version_id: null,
            share_token: null,
            downloads: false,
            created_at: now,
            project_id: null,
          };
      if (!fields.trackId && fields.projectId)
        track.project_id = (await read(tx, "projects", fields.projectId)).id;
      if (details.addressed_comment_id && !track.versions.some((mix) =>
        mix.comments.some((note) => note.id === details.addressed_comment_id),
      ))
        throw new AppError("Choose feedback from an existing mix of this track.");
      const version = {
        id: crypto.randomUUID(),
        track_id: track.id,
        filename: details.filename,
        label: details.label || "Mix " + (track.versions.length + 1),
        duration,
        peaks,
        mime: details.mime,
        size: details.size,
        bpm: details.bpm,
        musical_key: details.musical_key,
        change_note: details.change_note,
        addressed_comment_id: details.addressed_comment_id,
        created_at: now,
        comments: [],
        visualizers: [],
      };
      track.versions.unshift(version);
      track.current_version_id = version.id;
      tx.objectStore("tracks").put(track);
      tx.objectStore("owners").add(track.id, version.id);
      await result(tx.objectStore("audio").add({ bytes, type: details.mime }, version.id));
      return track;
    },
  );
}
async function projects(parts, method, data) {
  const [, projectId, child, trackId] = parts;
  return transaction(
    ["projects", "tracks"],
    method === "GET" ? "readonly" : "readwrite",
    async (tx) => {
      if (method === "GET" && !projectId) {
        const rows = await result(tx.objectStore("projects").getAll());
        const membership = tx.objectStore("tracks").index("project");
        rows.sort(
          (a, b) =>
            a.created_at.localeCompare(b.created_at) ||
            a.id.localeCompare(b.id),
        );
        return Promise.all(
          rows.map(async (row) => ({
            ...row,
            track_ids: await result(membership.getAllKeys(row.id)),
          })),
        );
      }
      if (
        (method === "POST" && !projectId) ||
        (method === "PATCH" && projectId && !child)
      ) {
        const project = projectId
          ? await read(tx, "projects", projectId)
          : { id: crypto.randomUUID(), created_at: stamp() };
        project.name = txt(data.name, 80, "project name", true);
        tx.objectStore("projects").put(project);
        return project;
      }
      if (child === "tracks" && trackId && ["PUT", "DELETE"].includes(method)) {
        const project = await read(tx, "projects", projectId);
        const track = await read(tx, "tracks", trackId);
        if (method === "DELETE" && track.project_id !== project.id)
          throw missing();
        track.project_id = method === "PUT" ? project.id : null;
        tx.objectStore("tracks").put(track);
        return { ok: true };
      }
      throw missing();
    },
  );
}
export async function guestRequest(path, method = "GET", fields = {}) {
  const parts = path.replace(/^\//, "").split("/");
  const [kind, id, action] = parts;
  if (kind === "projects") return projects(parts, method, fields);
  if (kind === "library" && method === "DELETE") {
    const stores = ["tracks", "owners", "audio", "projects"];
    return transaction(stores, "readwrite", (tx) => {
      for (const store of stores) tx.objectStore(store).clear();
      return { ok: true };
    });
  }
  const write = method !== "GET";
  return transaction(
    ["tracks", "owners"],
    write ? "readwrite" : "readonly",
    async (tx) => {
      const tracks = tx.objectStore("tracks");
      if (kind === "library" && !write) {
        const rows = await result(tracks.getAll());
        return rows
          .map(normalizeTrack)
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
      }
      const track =
        kind === "tracks"
          ? await read(tx, "tracks", id)
          : await sourceTrack(tx, id);
      if (kind === "tracks" && !action) {
        if (method === "GET") return track;
        if (method === "PATCH") {
          track.title = txt(
            fields.title ?? track.title,
            200,
            "track title",
            true,
          );
          track.tags = txt(fields.tags ?? track.tags, 300, "tag list");
          tracks.put(track);
          return track;
        }
      }
      if (kind === "tracks" && parts.length === 3 && action === "approval" && method === "PUT") {
        const { version_id, expected_version_id } = approvalFields(fields);
        if (version_id !== null && !track.versions.some((mix) => mix.id === version_id))
          throw new AppError("Choose a mix from this track.");
        if (track.approved_version_id !== version_id) {
          if (track.approved_version_id !== expected_version_id)
            throw new AppError("The approved mix changed. Review the latest approval and try again.", 409);
          track.approved_version_id = version_id;
          tracks.put(track);
        }
        return { approved_version_id: version_id };
      }
      const version = track.versions.find((mix) =>
        kind === "versions"
          ? mix.id === id
          : (kind === "comments" || kind === "visualizers") &&
            mix[kind].some((item) => item.id === id),
      );
      if (!version) throw missing();
      if (kind === "versions") {
        if (action === "track" && method === "GET") return track;
        if (!action && method === "PATCH") {
          Object.assign(version, versionPatch(fields, version));
          tracks.put(track);
          return { ok: true };
        }
        if (action === "comments" && method === "POST") {
          const note = noteFields(fields);
          if (note.time > version.duration)
            throw new AppError("Choose a time within this mix.");
          const created = {
            ...note,
            id: crypto.randomUUID(),
            version_id: id,
            resolved: false,
            created_at: stamp(),
          };
          version.comments.push(created);
          version.comments.sort((a, b) => a.time - b.time);
          tracks.put(track);
          tx.objectStore("owners").add(track.id, created.id);
          return created;
        }
        if (action === "visualizers") {
          if (method === "GET") return version.visualizers;
          if (method === "POST") {
            const value = validateVisualizer(version, fields);
            const now = stamp();
            const recipe = {
              ...value,
              id: crypto.randomUUID(),
              version_id: id,
              revision: 1,
              created_at: now,
              updated_at: now,
            };
            version.visualizers.unshift(recipe);
            tracks.put(track);
            tx.objectStore("owners").add(track.id, recipe.id);
            return recipe;
          }
        }
      }
      if (kind === "comments" && method === "PATCH") {
        const note = version.comments.find((item) => item.id === id);
        note.resolved = Boolean(fields.resolved);
        tracks.put(track);
        return { ok: true };
      }
      if (kind === "visualizers") {
        const index = version.visualizers.findIndex((item) => item.id === id);
        const recipe = version.visualizers[index];
        if (method === "GET") return recipe;
        if (method === "PATCH") {
          if (recipe.revision !== fields.revision)
            throw new AppError(
              "This visualizer changed in another window. Reopen it before saving again.",
              409,
            );
          const valid = validateVisualizer(version, {
            ...recipe,
            ...fields,
            settings: { ...recipe.settings, ...fields.settings },
          });
          Object.assign(recipe, valid, {
            revision: recipe.revision + 1,
            updated_at: stamp(),
          });
          version.visualizers.splice(index, 1);
          version.visualizers.unshift(recipe);
          tracks.put(track);
          return recipe;
        }
      }
      throw missing();
    },
  );
}
