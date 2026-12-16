import {
  roomSpec,
  folderFor,
  roomPath,
  roomSummary,
  liveRoom,
  unavailable,
  checkPermission,
  checkInvite,
  canReadRoom,
  passwordMatches,
  roomCookie,
  throttle,
  unavailableStorage,
} from "./private-rooms.mjs";
import { roomStorage, localRoomStorage } from "./room-storage.mjs";
import { storedComment, threadComments } from "./comment-threads.mjs";
import { AppError } from "./recipe-validation.mjs";
import { uuid } from "./hosted-validation.mjs";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};
const json = (value, extra = {}) =>
  Response.json(value, { headers: { ...headers, ...extra } });
const activityPath = (key) => "activity/" + key + ".json";
async function requestData(req) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError("Send JSON.", 415);
  const raw = await req.text();
  if (raw.length > 12000) throw new AppError("Request too large.", 413);
  let fields;
  try {
    fields = JSON.parse(raw);
  } catch {}
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw new AppError("Invalid details.");
  return fields;
}
async function metrics(storage, key) {
  try {
    return await storage.read(activityPath(key));
  } catch (err) {
    if (err.status === 404) return { plays: 0, visits: 0, events: [] };
    throw err;
  }
}
async function record(storage, key, event, visit = false) {
  try {
    const counts = await metrics(storage, key);
    if (event === "Play") {
      counts.plays++;
      if (visit) counts.visits++;
    }
    const now = Date.now();
    counts.events = [{ event, at: now }, ...counts.events].slice(0, 12);
    await storage.write(activityPath(key), counts, "metrics");
  } catch {
    console.warn("Afterbounce link activity unavailable");
  }
}
export async function handleRooms(
  req,
  parts,
  { db, store, stream, signedAudio },
) {
  const [_, key, action, version] = parts;
  const method = req.method;
  const storage = db ? roomStorage(db) : await localRoomStorage(store.DATA_DIR);
  const account = async () =>
    db
      ? await (await import("./supabase/server.js")).requireAccount()
      : { id: "local" };
  async function versions(owner, ids, includeComments = false) {
    let rows;
    if (db) {
      const query =
        "id,label,duration,media_key,filename,track:ab_tracks!ab_versions_owner_id_track_id_fkey!inner(title)" +
        (includeComments
          ? ",comments:ab_comments(id,version_id,body,time,author,created_at,resolved)"
          : "");
      const result = await db
        .from("ab_versions")
        .select(query)
        .eq("owner_id", owner)
        .in("id", ids);
      if (result.error) throw unavailableStorage();
      rows = result.data;
    } else
      rows = ids.map((id) => {
        const v = store.versionById(id);
        return {
          ...v,
          track: store.getTrack(v.track_id),
          comments: includeComments ? store.versionComments(id) : [],
        };
      });
    return ids.map((id) => {
      const v = rows.find((v) => v.id === id);
      if (!v) throw unavailable();
      return v;
    });
  }
  if (!key) {
    const owner = (await account()).id,
      folder = folderFor(owner);
    if (method === "GET") {
      const paths = await storage.list(folder);
      const summaries = await Promise.all(
        paths.map(async (path) => {
          try {
            const r = await storage.read(path);
            if (r.owner !== owner || path !== roomPath(r.key)) return null;
            return {
              ...roomSummary(r),
              activity: await metrics(storage, r.key),
            };
          } catch (e) {
            if (e.status === 404) return null;
            throw e;
          }
        }),
      );
      return json(
        summaries.filter(Boolean).sort((a, b) => b.created - a.created),
      );
    }
    if (method === "POST") {
      throttle("create-" + owner, 15);
      const spec = await roomSpec(owner, await requestData(req));
      if (!db && spec.invite)
        throw new AppError("Email invitations require a hosted account.");
      const sources = await versions(owner, spec.ids);
      spec.labels = sources.map((v) => v.track.title + " · " + v.label);
      if ((await storage.list(folder)).length >= 40)
        throw new AppError(
          "Turn off an old listening link first. You can keep up to 40.",
        );
      await storage.write(roomPath(spec.key), spec);
      return json(roomSummary(spec));
    }
    throw unavailable();
  }
  const path = roomPath(key);
  if (method === "DELETE" && !action) {
    const owner = (await account()).id;
    if (
      folderFor(owner) !== key.split("_")[0] ||
      (await storage.read(path)).owner !== owner
    )
      throw unavailable();
    await storage.remove(path);
    try {
      await storage.read(path);
      throw unavailableStorage();
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    await storage.remove(activityPath(key)).catch(() => {});
    return json({ ok: true });
  }
  const r = liveRoom(await storage.read(path), key);
  if (r.invite) checkInvite(r, await account());
  if (action === "unlock" && method === "POST" && r.digest) {
    throttle("unlock-" + key, 8);
    if (!(await passwordMatches(r, (await requestData(req)).password))) {
      await record(storage, key, "Passphrase rejected");
      throw new AppError("Incorrect passphrase.", 403);
    }
    await record(storage, key, "Passphrase accepted");
    return json({ ok: true }, { "Set-Cookie": roomCookie(r, !!db) });
  }
  if (!canReadRoom(req, r))
    throw new AppError("Enter the link passphrase.", 423);
  if (method === "GET" && !action) {
    const rows = await versions(r.owner, r.ids);
    return json({
      title: r.title,
      artist: r.artist,
      role: r.role,
      expires: r.expires,
      tracks: rows.map((v) => ({
        id: v.id,
        label: v.label,
        title: v.track.title,
        duration: v.duration,
      })),
    });
  }
  if (method === "POST" && action === "play") {
    throttle("play-" + key, 60);
    const data = await requestData(req);
    checkPermission(r, uuid(data.id), "play");
    await record(storage, key, "Play", data.visit === true);
    return json({ ok: true });
  }
  const id = uuid(version);
  checkPermission(r, id, action);
  if (action === "audio" || action === "download") {
    if (method !== "GET") throw unavailable();
    const [v] = await versions(r.owner, [id]);
    liveRoom(r, key);
    return db
      ? signedAudio(
          db,
          v,
          action === "download",
          Math.max(
            1,
            Math.min(
              60,
              r.expires ? Math.floor((r.expires - Date.now()) / 1000) : 60,
            ),
          ),
        )
      : stream(req, store.MEDIA_DIR, v, action === "download");
  }
  if (action === "resolve" && method === "POST" && db) {
    throttle("resolve-" + key, 20);
    const data = await requestData(req);
    if (typeof data.resolved !== "boolean")
      throw new AppError("Choose the new thread status.");
    const [v] = await versions(r.owner, [id], true);
    const target = threadComments(v.comments).find(
      (c) => c.id === uuid(data.id),
    );
    if (!target) throw unavailable();
    liveRoom(await storage.read(path), key);
    const saved = await db
      .from("ab_comments")
      .update({ resolved: data.resolved })
      .eq("owner_id", r.owner)
      .eq("version_id", id)
      .eq("id", target.id)
      .select("id")
      .single();
    if (saved.error) throw unavailableStorage();
    return json(saved.data);
  }
  if (action !== "comments" || !["POST", "GET"].includes(method))
    throw unavailable();
  const [v] = await versions(r.owner, [id], true);
  if (method === "GET")
    return json(db ? threadComments(v.comments) : v.comments);
  throttle("comments-" + key, 20);
  const data = await requestData(req);
  data.version_id = id;
  const note = db ? storedComment(data, v.comments) : null;
  if (note && note.time > v.duration)
    throw new AppError("Choose a time within this mix.");
  // Check the grant again after reading the conversation and validating the write.
  liveRoom(await storage.read(path), key);
  if (!db) return json(store.commentOnVersion(id, data));
  const saved = await db
    .from("ab_comments")
    .insert({ ...note, owner_id: r.owner, version_id: id })
    .select("id")
    .single();
  if (saved.error) throw unavailableStorage();
  return json(saved.data);
}
