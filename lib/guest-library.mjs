import { reviewMixes, sampleProjectId, sampleTrackId } from "./sample-review.mjs";
import { artistSampleUrl, demoMasterId, demoWaveform } from "./demo-master.mjs";
import { checkProjectOrder, projectOrderFields } from "./project-order.mjs";
import { AppError, validateVisualizer } from "./recipe-validation.mjs";
import {
  approvalFields,
  noteFields,
  txt,
  uploadMetadata,
  versionPatch,
} from "./hosted-validation.mjs";

// Metadata and audio are separate so opening the library never reads every recording.
const guestLibrary = "afterbounce-guest";
const sampleLibrary = "afterbounce-sample-workspace";
const openings = new Map();

function openLibrary(name) {
  if (!globalThis.indexedDB)
    throw new AppError(
      "Browser storage is unavailable. Allow site storage to use the guest library.",
    );
  if (!openings.has(name)) {
    const opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 3);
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
        if (oldVersion > 0 && oldVersion < 3) {
          // Preserve the previous library's newest-first display for existing members.
          const tx = request.transaction;
          const membership = tx.objectStore("tracks").index("project");
          const cursor = tx.objectStore("projects").openCursor();
          cursor.onsuccess = () => {
            const project = cursor.result;
            if (!project) return;
            const members = membership.getAll(project.key);
            members.onsuccess = () => {
              const tracks = members.result.sort((a, b) => b.created_at.localeCompare(a.created_at));
              project.update({ ...project.value, track_ids: tracks.map((track) => track.id) });
              project.continue();
            };
          };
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
          openings.delete(name);
        };
        db.onclose = () => {
          openings.delete(name);
        };
        resolve(db);
      };
    }).catch((error) => {
      openings.delete(name);
      throw error;
    });
    openings.set(name, opening);
  }
  return openings.get(name);
}
function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction(stores, mode, run, name = guestLibrary) {
  try {
    const db = await openLibrary(name);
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
// The consent screen holds this detached metadata, including the immutable mix IDs.
// Loading the screen doesn't read audio or start a hosted transfer.
export async function readGuestCopySnapshot(trackId) {
  const track = await transaction(["tracks"], "readonly", (tx) => read(tx, "tracks", trackId));
  return { track };
}
export async function guestAudio(versionId) {
  const audio = await transaction(["audio"], "readonly", (tx) =>
    read(tx, "audio", versionId),
  );
  // Existing libraries store Blobs. New records keep their bytes and MIME type.
  return audio instanceof Blob ? audio : new Blob([audio.bytes], { type: audio.type });
}

// Write membership and its place in the sequence in the same IndexedDB transaction.
async function moveToProject(tx, track, project) {
  const destination = project?.id ?? null;
  if (track.project_id === destination) return;
  const projects = tx.objectStore("projects");
  if (track.project_id) {
    const previous = await read(tx, "projects", track.project_id);
    previous.track_ids = previous.track_ids.filter((id) => id !== track.id);
    projects.put(previous);
  }
  if (project) {
    project.track_ids.push(track.id);
    projects.put(project);
  }
  track.project_id = destination;
}

export async function openDemoMaster() {
  try { return await guestRequest("versions/" + demoMasterId + "/track"); }
  catch (error) { if (error.status !== 404) throw error; }
  const response = await fetch(artistSampleUrl(true));
  if (!response.ok) throw new AppError("The demo audio could not load. Refresh to try again.");
  const file = new File([await response.blob()], "Melody to master - Final master.wav", { type: "audio/wav" });
  return writeGuestMix(file, { title: "Melody to master", label: "Final master", bpm: 61 }, demoWaveform, true);
}
export function storeGuestMix(file, fields, waveform) {
  return writeGuestMix(file, fields, waveform, false);
}
async function writeGuestMix(file, fields, waveform, demo) {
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
      if (demo && await result(tx.objectStore("owners").get(demoMasterId)))
        return sourceTrack(tx, demoMasterId); // A second tab opened it concurrently.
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
        await moveToProject(tx, track, await read(tx, "projects", fields.projectId));
      if (details.addressed_comment_id && !track.versions.some((mix) =>
        mix.comments.some((note) => note.id === details.addressed_comment_id),
      ))
        throw new AppError("Choose feedback from an existing mix of this track.");
      const version = {
        id: demo ? demoMasterId : crypto.randomUUID(),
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
async function projects(parts, method, data, name) {
  const [, projectId, child, trackId] = parts;
  return transaction(
    ["projects", "tracks"],
    method === "GET" ? "readonly" : "readwrite",
    async (tx) => {
      if (method === "GET" && !projectId) {
        const rows = await result(tx.objectStore("projects").getAll());
        return rows.sort(
          (a, b) =>
            a.created_at.localeCompare(b.created_at) ||
            a.id.localeCompare(b.id),
        );
      }
      if (
        (method === "POST" && !projectId) ||
        (method === "PATCH" && projectId && !child)
      ) {
        const project = projectId
          ? await read(tx, "projects", projectId)
          : { id: crypto.randomUUID(), created_at: stamp(), track_ids: [] };
        project.name = txt(data.name, 80, "project name", true);
        tx.objectStore("projects").put(project);
        return project;
      }
      if (parts.length === 3 && child === "order" && method === "PUT") {
        const order = projectOrderFields(data);
        const project = await read(tx, "projects", projectId);
        checkProjectOrder(project.track_ids, order);
        project.track_ids = order.track_ids;
        tx.objectStore("projects").put(project);
        return { track_ids: project.track_ids };
      }
      if (child === "tracks" && trackId && ["PUT", "DELETE"].includes(method)) {
        const project = await read(tx, "projects", projectId);
        const track = await read(tx, "tracks", trackId);
        if (method === "DELETE" && track.project_id !== project.id)
          throw missing();
        await moveToProject(tx, track, method === "PUT" ? project : null);
        tx.objectStore("tracks").put(track);
        return { ok: true };
      }
      throw missing();
    },
    name,
  );
}

function workspaceRequest(path, method, fields, name) {
  const parts = path.replace(/^\//, "").split("/");
  const [kind, id, action] = parts;
  if (kind === "projects") return projects(parts, method, fields, name);
  if (kind === "library" && method === "DELETE") {
    const stores = ["tracks", "owners", "audio", "projects"];
    return transaction(stores, "readwrite", (tx) => {
      for (const store of stores) tx.objectStore(store).clear();
      return { ok: true };
    }, name);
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
    name,
  );
}

export function guestRequest(path, method = "GET", fields = {}) {
  return workspaceRequest(path, method, fields, guestLibrary);
}

const arrangementId = "c834ff13-1bf0-426e-9649-b26bf40c7918";
const masterId = "c834ff13-1bf0-426e-9649-b26bf40c7919";
// Existing notes in the drum/master demo belong to those recordings.
const reviewLibrary = sampleLibrary + "-melody-percussion";
const sampleSeeds = new Map();

function seedSampleWorkspace(name) {
  if (sampleSeeds.has(name)) return sampleSeeds.get(name);
  const ready = import("../app/lab/sample-overviews.json", { with: { type: "json" } })
    .then(({ default: overviews }) =>
      transaction(
        ["tracks", "projects", "owners"],
        "readwrite",
        async (tx) => {
          const tracks = tx.objectStore("tracks");
          if (await result(tracks.getKey(sampleTrackId))) return;
          const first = "2026-12-01T20:00:00Z";
          const second = "2026-12-02T20:00:00Z";
          const cue = {
            id: "c834ff13-1bf0-426e-9649-b26bf40c7920",
            author: "Sample collaborator",
            time: 4.2,
            body: "Could the low end come up here? The drums are in, but this section still feels light.",
            version_id: arrangementId,
            resolved: false,
            created_at: first,
          };
          const version = (id, label, peaks, date, comments, change_note) => ({
            id,
            track_id: sampleTrackId,
            label,
            filename: label + ".wav",
            duration: demoWaveform.duration,
            peaks,
            mime: "audio/wav",
            bpm: 61,
            musical_key: "",
            created_at: date,
            comments,
            visualizers: [],
            change_note,
          });
          const pair = name === reviewLibrary;
          const versions = pair ? reviewMixes.map(({ id, label }, i) => ({
            ...version(id, label, i ? overviews.percussion.peaks : overviews.melody.peaks, i ? second : first, [], ""),
            filename: label + ".mp3", mime: "audio/mpeg", bpm: null,
          })).reverse() : [
            version(masterId, "Final master", demoWaveform.peaks, second, [], "Added weight to the low end."),
            version(arrangementId, "Drum arrangement", overviews.original.peaks, first, [cue], ""),
          ];
          tracks.add({
            id: sampleTrackId,
            title: "Melody to master",
            tags: pair ? "" : "Sample",
            project_id: sampleProjectId,
            current_version_id: versions[0].id,
            created_at: first,
            approved_version_id: null,
            share_token: null,
            downloads: false,
            versions,
          });
          tx.objectStore("projects").add({
            id: sampleProjectId,
            name: "Melody to master sessions",
            created_at: first,
            track_ids: [sampleTrackId],
          });
          for (const mix of versions) {
            tx.objectStore("owners").add(sampleTrackId, mix.id);
            for (const note of mix.comments) tx.objectStore("owners").add(sampleTrackId, note.id);
          }
        },
        name,
      ),
    )
    .catch((error) => {
      sampleSeeds.delete(name);
      throw error;
    });
  sampleSeeds.set(name, ready);
  return ready;
}

export const sampleWorkspaceRequest = requestSample.bind(null, sampleLibrary);
export const sampleReviewRequest = requestSample.bind(null, reviewLibrary);

async function requestSample(name, path, method = "GET", fields = {}) {
  const allowed =
    method === "GET" ||
    (method === "POST" && /^versions\/[^/]+\/comments$/.test(path)) ||
    (method === "PATCH" && /^comments\/[^/]+$/.test(path)) ||
    (method === "PUT" && /^tracks\/[^/]+\/approval$/.test(path));
  if (!allowed) throw new AppError("Open your own library to make that change.", 403);
  await seedSampleWorkspace(name);
  return workspaceRequest(path, method, fields, name);
}

export async function sampleWorkspaceAudio(versionId) {
  if (versionId !== masterId && versionId !== arrangementId) throw missing();
  const response = await fetch(artistSampleUrl(versionId === masterId));
  if (!response.ok) throw new AppError("This sample mix could not load. Try again.");
  return response.blob();
}
