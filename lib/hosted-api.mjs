import { linkDirectory, linkChange, linkChanged } from "./link-directory.mjs";
import { storedComment, threadComments } from "./comment-threads.mjs";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { checkCopyAccount, copyDestination, guestCopySnapshot } from "./guest-copy-server.mjs";
import { projectShareFields } from "./project-share.mjs";
import { projectOrderFields } from "./project-order.mjs";
import { AppError, validateVisualizer } from "./recipe-validation.mjs";
import {
  bucket,
  uuid,
  txt,
  versionPatch,
  expectedChangeNote,
  approvalFields,
  commentPermission,
  changeNoteConflict,
  audioFile,
  uploadMetadata,
} from "./hosted-validation.mjs";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
const json = (value) => Response.json(value, { headers: privateHeaders });
const versionFields =
  "id,track_id,label,filename,mime,size,duration,bpm,musical_key,change_note,peaks,created_at,guest_history_order";
const commentFields = "id,version_id,author,body,time,resolved,created_at";
const recipeFields =
  "id,version_id,name,start,end,settings,revision,created_at,updated_at";
const trackFields = "id,title,tags,current_version_id,downloads,allow_comments,created_at,approval:ab_track_approvals(approved_version_id)";
function trackProjection(guest) {
  const recipes = guest ? "" : `,visualizers:ab_visualizers(${recipeFields})`;
  return `${trackFields}${guest ? "" : ",share_token"},versions:ab_versions!ab_versions_owner_id_track_id_fkey(${versionFields},feedback:ab_revision_feedback(comment_id),comments:ab_comments(${commentFields})${recipes})`;
}
function sortTrack(track) {
  track.approved_version_id = track.approval?.approved_version_id ?? null;
  delete track.approval;
  track.versions.sort((a, b) => {
    // Hosted revisions follow the imported history, whose guest order can
    // disambiguate timestamps saved in the same millisecond.
    if (a.guest_history_order != null && b.guest_history_order != null)
      return b.guest_history_order - a.guest_history_order;
    if (a.guest_history_order != null) return 1;
    if (b.guest_history_order != null) return -1;
    return b.created_at.localeCompare(a.created_at);
  });
  for (const version of track.versions) {
    delete version.guest_history_order;
    version.addressed_comment_id = version.feedback?.comment_id ?? null;
    delete version.feedback;
    version.comments = threadComments(version.comments).sort(
      (a, b) => a.time - b.time || a.created_at.localeCompare(b.created_at),
    );
    version.visualizers?.sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at),
    );
  }
  return track;
}
async function result(query) {
  const { data, error } = await query;
  if (!error) return data;
  if (error.code === "P0002")
    throw new AppError("This item is unavailable.", 404);
  if (error.code === "P0429")
    throw new AppError(
      "Give the room a minute before adding another note.",
      429,
    );
  if (error.code === "AB001")
    throw new AppError("Choose feedback from an existing mix of this track.");
  if (error.code === "AB002")
    throw new AppError("The approved mix changed. Review the latest approval and try again.", 409);
  if (error.code === "AB003")
    throw new AppError("Choose a mix from this track.");
  if (error.code === "AB004")
    throw new AppError("This project changed. Review the latest track order and try again.", 409);
  if (error.code === "AB005")
    throw new AppError("Choose each track in the project exactly once.");
  if (error.code === "AB007")
    throw new AppError("This link is listen-only.", 403);
  if (error.code === "AB006")
    throw new AppError("This project link changed. Review its current setting and try again.", 409);
  if (error.code === "22023" || error.code === "23514")
    throw new AppError(
      "The mix or its details could not be saved. Check the uploaded file and try again.",
      400,
    );
  // Database and Storage errors can contain private paths. Keep the HTTP error generic.
  console.error(
    "Afterbounce hosted request failed",
    error.code || error.status || "storage",
  );
  throw new AppError(
    "The hosted library is unavailable. Please try again.",
    503,
  );
}
// Project membership can span multiple PostgREST pages. A stable ID cursor
// avoids skipping an existing track if another tab files or uploads one mid-read.
async function ownerRows(makeQuery) {
  const rows = [];
  let lastId;
  const pageSize = 500;
  for (;;) {
    let query = makeQuery().order("id").limit(pageSize);
    if (lastId) query = query.gt("id", lastId);
    const page = await result(query);
    rows.push(...page);
    if (page.length < pageSize) return rows;
    lastId = page[page.length - 1].id;
  }
}
async function one(query) {
  const data = await result(query.maybeSingle());
  if (!data) throw new AppError("This item is unavailable.", 404);
  return data;
}
export async function editHostedVersion(db, owner, id, fields) {
  const expected = expectedChangeNote(fields);
  const versions = db.from("ab_versions");
  let update = versions.update(versionPatch(fields)).eq("owner_id", owner).eq("id", id);
  if (expected !== undefined) update = update.eq("change_note", expected);
  const updated = await result(update.select("id").maybeSingle());
  if (updated) return;
  if (expected !== undefined) {
    await one(versions.select("id").eq("owner_id", owner).eq("id", id));
    throw changeNoteConflict();
  }
  throw new AppError("This item is unavailable.", 404);
}
export async function setHostedApproval(db, owner, id, fields) {
  const { version_id, expected_version_id } = approvalFields(fields);
  const approved = await result(db.rpc("ab_set_approval", {
    account: owner, track: id, desired_mix: version_id, expected_mix: expected_version_id,
  }));
  return { approved_version_id: approved };
}
export async function listHostedProjects(db, owner) {
  const rows = await ownerRows(() => db.from("ab_projects").select("id,name,track_ids,created_at,share_token,share_revision").eq("owner_id", owner));
  rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return rows.map(({ id, name, track_ids, share_token, share_revision }) => ({ id, name, track_ids, share_token, share_revision }));
}
export async function setHostedProjectOrder(db, owner, id, fields) {
  const { expected_track_ids, track_ids } = projectOrderFields(fields);
  const saved = await result(db.rpc("ab_reorder_project", {
    account: owner, project: id, expected: expected_track_ids, desired: track_ids,
  }));
  return { track_ids: saved };
}
export async function setHostedProjectShare(db, owner, id, fields) {
  const { enabled, expected_revision } = projectShareFields(fields);
  return result(db.rpc("ab_set_project_share", {
    account: owner, project: id, enabled, expected: expected_revision,
  }));
}
async function body(req) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError("Send request details as JSON.", 415);
  let fields;
  try {
    fields = await req.json();
  } catch {
    throw new AppError("Invalid request details.");
  }
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw new AppError("Invalid request details.");
  return fields;
}
function serviceClient() {
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !url)
    throw new AppError("The hosted library is awaiting configuration.", 503);
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
async function ownerId() {
  const { requireAccount } = await import("./supabase/server.js");
  return uuid((await requireAccount()).id);
}
async function signedAudio(db, v, download, expiresIn = 600) {
  const { signedUrl } = await result(
    db.storage.from(bucket).createSignedUrl(v.media_key, expiresIn, {
      download: download ? v.filename : false,
    }),
  );
  return new Response(null, {
    status: 307,
    headers: { ...privateHeaders, Location: signedUrl },
  });
}
async function guestResponse(req, p, db) {
  const token = uuid(p[1]);
  if (req.method === "GET" && p.length === 2) {
    const track = await one(
      db
        .from("ab_tracks")
        .select(trackProjection(true))
        .eq("share_token", token),
    );
    return json(sortTrack(track));
  }
  if (req.method === "POST" && p.length === 3 && p[2] === "comments") {
    const fields = await body(req);
    const mix = uuid(fields.version_id);
    let rows;
    if (fields.reply_to != null) {
      // Scope the parent lookup to the same active link and version. The RPC
      // rechecks permissions at insertion, including revocation mid-request.
      const source = await one(db.from("ab_versions")
        .select(`track:ab_tracks!ab_versions_owner_id_track_id_fkey!inner(allow_comments),comments:ab_comments(${commentFields})`)
        .eq("id", mix).eq("track.share_token", token));
      if (!source.track.allow_comments) throw new AppError("This link is listen-only.", 403);
      rows = source.comments;
    }
    const note = storedComment(fields, rows);
    const id = await result(
      db.rpc("ab_guest_note", {
        token,
        mix,
        guest: note.author,
        note: note.body,
        at_seconds: note.time,
      }),
    );
    return json({ id });
  }
  throw new AppError("Not found.", 404);
}
async function guestAudio(req, id, token, db) {
  const version = await one(
    db
      .from("ab_versions")
      .select(
        "media_key,filename,track:ab_tracks!ab_versions_owner_id_track_id_fkey!inner(downloads)",
      )
      .eq("id", uuid(id))
      .eq("track.share_token", uuid(token)),
  );
  const download = new URL(req.url).searchParams.has("download");
  if (download && !version.track.downloads)
    throw new AppError("Downloads are disabled for this track.", 403);
  return signedAudio(db, version, download);
}
async function projectListeningResponse(req, p, db) {
  const token = uuid(p[1]);
  if (req.method === "GET" && p.length === 2) {
    const manifest = await result(db.rpc("ab_project_manifest", { token }));
    if (!manifest) throw new AppError("Project listening link unavailable.", 404);
    return json(manifest);
  }
  if (req.method === "GET" && p.length === 4 && p[2] === "audio") {
    if (new URL(req.url).searchParams.has("download"))
      throw new AppError("This project link is for listening.", 403);
    const media_key = await result(db.rpc("ab_project_audio_key", { token, mix: uuid(p[3]) }));
    if (!media_key) throw new AppError("This mix is unavailable.", 404);
    return signedAudio(db, { media_key }, false, 60);
  }
  throw new AppError("Not found.", 404);
}
export async function hostedGuestCopyStatus(db, owner, accountId, sourceTrackId) {
  checkCopyAccount(owner, accountId);
  const existing = await result(db.from("ab_tracks").select("id,current_version_id")
    .eq("owner_id", owner).eq("guest_source_id", uuid(sourceTrackId)).maybeSingle());
  return existing ? { alreadyCopied: true, trackId: existing.id, versionId: existing.current_version_id } :
    { alreadyCopied: false };
}

export async function copyHostedGuestTrack(db, owner, action, fields) {
  const sourceId = action === "complete" ? fields.track?.id : fields.sourceTrackId;
  const status = await hostedGuestCopyStatus(db, owner, fields.accountId, sourceId);
  if (status.alreadyCopied) return status;
  if (action === "complete") {
    return result(db.rpc("ab_copy_guest_track", { account: owner, snapshot: guestCopySnapshot(owner, fields.track) }));
  }
  const { trackId, versionId, path, mime, size } = copyDestination(owner, sourceId, fields.sourceMixId, fields);
  const alreadyUploaded = await result(db.rpc("ab_guest_copy_has_audio", {
    account: owner, object_key: path, expected_size: size, expected_mime: mime,
  }));
  const token = alreadyUploaded ? null :
    (await result(db.storage.from(bucket).createSignedUploadUrl(path, { upsert: false }))).token;
  return { trackId, versionId, path, mime, token, alreadyUploaded };
}

export async function hostedResponse(req, p) {
  const db = serviceClient();
  if(p[0]==="rooms"){const {handleRooms}=await import("./room-handler.mjs");return handleRooms(req,p,{db,signedAudio})}
  if (p[0] === "shared-projects") return projectListeningResponse(req, p, db);
  if (p[0] === "shared") return guestResponse(req, p, db);
  const url = new URL(req.url),
    method = req.method;
  if (
    method === "GET" &&
    p.length === 2 &&
    p[0] === "audio" &&
    url.searchParams.has("share")
  )
    return guestAudio(req, p[1], url.searchParams.get("share"), db);
  const owner = await ownerId();
  if (p[0] === "guest-copy" && p.length === 2 && method === "GET")
    return json(await hostedGuestCopyStatus(db, owner, url.searchParams.get("accountId"), p[1]));
  if (p[0] === "guest-copy" && p.length === 2 && ["prepare", "complete"].includes(p[1]) && method === "POST")
    return json(await copyHostedGuestTrack(db, owner, p[1], await body(req)));
  const owned = (table, columns) =>
    db.from(table).select(columns).eq("owner_id", owner);
  const track = async (id) =>
    sortTrack(
      await one(owned("ab_tracks", trackProjection(false)).eq("id", uuid(id))),
    );
  const version = (id, columns = "id,duration") =>
    one(owned("ab_versions", columns).eq("id", uuid(id)));
  if (p[0] === "links") {
    if (p.length === 1 && method === "GET") {
      const [projects, tracks, profile] = await Promise.all([
        listHostedProjects(db, owner),
        ownerRows(() => owned("ab_tracks",
          "id,title,share_token,allow_comments,downloads,created_at,current_version_id,versions:ab_versions!ab_versions_owner_id_track_id_fkey(id,label)")),
        result(owned("ab_profiles", "published,featured_token").maybeSingle()),
      ]);
      return json(linkDirectory(projects, tracks.map(t => ({
        ...t,
        mix: t.versions.find(v => v.id === t.current_version_id)?.label,
        versions: t.versions.length,
      })), profile));
    }
    if (p.length === 2 && method === "PATCH") {
      const fields = await body(req);
      const updated = await result(db.from("ab_tracks").update(linkChange(fields))
        .eq("owner_id", owner).eq("id", uuid(p[1])).eq("share_token", uuid(fields.token))
        .select("id").maybeSingle());
      if (!updated) throw linkChanged();
      return json({ ok: true });
    }
  }
  if (p[0] === "projects") {
    if (p.length === 1 && method === "GET") {
      return json(await listHostedProjects(db, owner));
    }
    if (p.length === 3 && p[2] === "share" && method === "PUT") {
      return json(await setHostedProjectShare(db, owner, uuid(p[1]), await body(req)));
    }
    if (p.length === 3 && p[2] === "order" && method === "PUT") {
      return json(await setHostedProjectOrder(db, owner, uuid(p[1]), await body(req)));
    }
    if (
      (p.length === 1 && method === "POST") ||
      (p.length === 2 && method === "PATCH")
    ) {
      const { name } = await body(req);
      if (typeof name !== "string" || !name.trim() || name.trim().length > 80)
        throw new AppError("Give the project a name of up to 80 characters.");
      const table = db.from("ab_projects");
      const query =
        method === "POST"
          ? table.insert({ name: name.trim(), owner_id: owner })
          : table
              .update({ name: name.trim() })
              .eq("owner_id", owner)
              .eq("id", uuid(p[1]));
      return json(await one(query.select("id,name")));
    }
    if (
      p.length === 4 &&
      p[2] === "tracks" &&
      ["PUT", "DELETE"].includes(method)
    ) {
      const project = uuid(p[1]);
      await one(owned("ab_projects", "id").eq("id", project));
      let query = db
        .from("ab_tracks")
        .update({ project_id: method === "PUT" ? project : null })
        .eq("owner_id", owner)
        .eq("id", uuid(p[3]));
      if (method === "DELETE") query = query.eq("project_id", project);
      await one(query.select("id"));
      return json({ ok: true });
    }
  }
  if (p[0] === "library" && p.length === 1 && method === "GET") {
    const rows = await ownerRows(() => owned("ab_tracks", trackProjection(false)));
    rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return json(rows.map(sortTrack));
  }
  if (p[0] === "tracks") {
    const id = uuid(p[1]);
    if (p.length === 2 && method === "GET") return json(await track(id));
    if (p.length === 2 && method === "PATCH") {
      const f = await body(req),
        values = {};
      if (f.title !== undefined)
        values.title = txt(f.title, 200, "title", true);
      if (f.tags !== undefined) values.tags = txt(f.tags, 300, "tag list");
      if (f.allow_comments !== undefined) values.allow_comments = commentPermission(f.allow_comments);
      if (f.downloads !== undefined) {
        if (typeof f.downloads !== "boolean")
          throw new AppError("Choose a download setting.");
        values.downloads = f.downloads;
      }
      if (Object.keys(values).length)
        await one(
          db
            .from("ab_tracks")
            .update(values)
            .eq("owner_id", owner)
            .eq("id", id)
            .select("id"),
        );
      return json(await track(id));
    }
    if (p.length === 3 && p[2] === "approval" && method === "PUT")
      return json(await setHostedApproval(db, owner, id, await body(req)));
    if (p.length === 3 && p[2] === "share" && method === "POST") {
      const { enabled = true } = await body(req);
      if (typeof enabled !== "boolean")
        throw new AppError("Choose a sharing setting.");
      await result(db.rpc("ab_share", { account: owner, track: id, enabled }));
      return json(await track(id));
    }
  }
  if (p[0] === "uploads" && p.length === 2 && method === "POST") {
    const f = await body(req),
      file = audioFile(f),
      trackId = f.trackId ? uuid(f.trackId) : null;
    const projectId = !trackId && f.projectId ? uuid(f.projectId) : null;
    if (p[1] === "prepare") {
      if (projectId) await one(owned("ab_projects", "id").eq("id", projectId));
      if (trackId) await one(owned("ab_tracks", "id").eq("id", trackId));
      const versionId = randomUUID(),
        objectKey = `${owner}/${versionId}.${file.ext}`;
      const { token } = await result(
        db.storage
          .from(bucket)
          .createSignedUploadUrl(objectKey, { upsert: false }),
      );
      return json({ versionId, path: objectKey, token, mime: file.mime });
    }
    if (p[1] === "complete") {
      const details = uploadMetadata(f),
        id = uuid(f.versionId);
      // Normal upload tickets use random UUIDv4. Guest copy objects have
      // separate deterministic UUIDv8 keys and commit only with their history.
      if (id[14] !== "4") throw new AppError("Use the original upload ticket.");
      const trackIdSaved = await result(
        db.rpc(projectId ? "ab_finish_project_upload" : "ab_finish_upload", {
          account: owner,
          version: id,
          ...(projectId ? { project: projectId } : { track: trackId }),
          object_key: `${owner}/${id}.${file.ext}`,
          details,
        }),
      );
      return json(await track(trackIdSaved));
    }
  }
  if (p[0] === "versions") {
    const id = uuid(p[1]);
    if (p.length === 3 && p[2] === "track" && method === "GET") {
      const mix = await version(id, "track_id");
      return json(await track(mix.track_id));
    }
    if (p.length === 2 && method === "PATCH") {
      await editHostedVersion(db, owner, id, await body(req));
      return json({ ok: true });
    }
    if (p.length === 3 && p[2] === "comments" && method === "GET") {
      const mix = await version(id, `id,comments:ab_comments(${commentFields})`);
      return json(threadComments(mix.comments));
    }
    if (p.length === 3 && p[2] === "comments" && method === "POST") {
      const fields = await body(req);
      const mix = await version(id, fields.reply_to == null ? "id,duration" :
        `id,duration,comments:ab_comments(${commentFields})`);
      const note = storedComment(fields, mix.comments);
      if (note.time > mix.duration)
        throw new AppError("Choose a time within this mix.");
      const saved = await one(
        db.from("ab_comments")
          .insert({ ...note, owner_id: owner, version_id: id })
          .select(commentFields),
      );
      return json(fields.reply_to == null ? saved : { id: saved.id });
    }
    if (p.length === 3 && p[2] === "visualizers") {
      const mix = await version(id);
      if (method === "GET")
        return json(
          await result(
            owned("ab_visualizers", recipeFields)
              .eq("version_id", id)
              .order("updated_at", { ascending: false }),
          ),
        );
      if (method === "POST") {
        const values = validateVisualizer(mix, await body(req));
        return json(
          await one(
            db
              .from("ab_visualizers")
              .insert({ ...values, owner_id: owner, version_id: id })
              .select(recipeFields),
          ),
        );
      }
    }
  }
  if (p[0] === "comments" && p.length === 2 && method === "PATCH") {
    const { resolved } = await body(req);
    if (typeof resolved !== "boolean")
      throw new AppError("Choose a note status.");
    await one(
      db
        .from("ab_comments")
        .update({ resolved })
        .eq("owner_id", owner)
        .eq("id", uuid(p[1]))
        .select("id"),
    );
    return json({ ok: true });
  }
  if (p[0] === "visualizers" && p.length === 2) {
    const current = await one(
      owned("ab_visualizers", recipeFields).eq("id", uuid(p[1])),
    );
    if (method === "GET") return json(current);
    if (method === "PATCH") {
      const f = await body(req);
      const conflict = () =>
        new AppError(
          "This visualizer changed in another window. Reopen it or save a separate copy.",
          409,
        );
      if (f.revision !== current.revision) throw conflict();
      if (
        f.settings !== undefined &&
        (!f.settings ||
          typeof f.settings !== "object" ||
          Array.isArray(f.settings))
      )
        throw new AppError("Provide visualizer settings.");
      const values = validateVisualizer(await version(current.version_id), {
        ...current,
        ...f,
        settings: { ...current.settings, ...f.settings },
      });
      const updated = await result(
        db
          .from("ab_visualizers")
          .update({
            ...values,
            revision: current.revision + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("owner_id", owner)
          .eq("id", current.id)
          .eq("revision", current.revision)
          .select(recipeFields)
          .maybeSingle(),
      );
      if (!updated) throw conflict();
      return json(updated);
    }
  }
  if (p[0] === "audio" && p.length === 2 && method === "GET")
    return signedAudio(
      db,
      await version(p[1], "media_key,filename"),
      url.searchParams.has("download"),
    );
  throw new AppError("Not found.", 404);
}
