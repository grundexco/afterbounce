import { AppError } from "../../../lib/recipe-validation.mjs";
import { isHostedMode } from "../../../lib/supabase/config.js";
import { createReadStream, statSync } from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function guard(req, hosted) {
  const host = req.headers.get("host")?.split(":")[0];
  if (!hosted && !["localhost", "127.0.0.1"].includes(host))
    throw new AppError("Afterbounce is running locally on this Mac.", 403);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host"))
    throw new AppError("Request origin not allowed.", 403);
}
const json = (data) =>
  Response.json(data, { headers: { "Cache-Control": "no-store" } });
function streamAudio(req, directory, v, download = false) {
  const file = path.join(directory, v.media_key);
  const size = statSync(file).size;
  const headers = {
    "Content-Type": v.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (download)
    headers["Content-Disposition"] =
      `attachment; filename*=UTF-8''${encodeURIComponent(v.filename)}`;
  let start = 0,
    end = size - 1,
    status = 200;
  const range = req.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2]))
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    if (!match[1]) {
      const suffix = Number(match[2]);
      if (suffix <= 0) return new Response(null, { status: 416 });
      start = Math.max(0, size - suffix);
    } else {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    }
    if (start >= size || start > end)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(end - start + 1);
  return new Response(
    Readable.toWeb(createReadStream(file, { start, end })),
    { status, headers },
  );
}
async function handle(req, context) {
  try {
    const hosted = isHostedMode();
    guard(req, hosted);
    if (hosted) {
      const { hostedResponse } = await import("../../../lib/hosted-api.mjs");
      return await hostedResponse(req, (await context.params).path);
    }
    const store = await import("../../../lib/store.mjs");
    const { path: p } = await context.params;
    const method = req.method;
    if(p[0]==="rooms"){const {handleRooms}=await import("../../../lib/room-handler.mjs");return await handleRooms(req,p,{store,stream:streamAudio})}
    if (p[0] === "links") {
      if (p.length === 1 && method === "GET") return json(store.listLinks());
      if (p.length === 2 && method === "PATCH")
        return json(store.updateLink(p[1], await req.json()));
    }
    if (p[0] === "projects") {
      if (p.length === 1 && method === "GET") return json(store.listProjects());
      if (p.length === 1 && method === "POST")
        return json(store.saveProject((await req.json()).name));
      if (p.length === 3 && p[2] === "share" && method === "PUT") {
        const fields = await req.json().catch(() => { throw new AppError("Invalid request details."); });
        return json(store.setProjectShare(p[1], fields));
      }
      if (p.length === 3 && p[2] === "order" && method === "PUT") {
        const fields = await req.json().catch(() => { throw new AppError("Invalid request details."); });
        return json(store.setProjectOrder(p[1], fields));
      }
      if (p.length === 2 && method === "PATCH")
        return json(store.saveProject((await req.json()).name, p[1]));
      if (
        p.length === 4 &&
        p[2] === "tracks" &&
        ["PUT", "DELETE"].includes(method)
      )
        return json(store.fileTrack(p[1], p[3], method === "DELETE"));
    }
    if (p[0] === "library" && method === "GET") return json(store.library());
    if (p[0] === "tracks" && p.length === 2 && method === "GET")
      return json(store.getTrack(p[1]));
    if (p[0] === "tracks" && p.length === 2 && method === "PATCH")
      return json(store.editTrack(p[1], await req.json()));
    if (p[0] === "tracks" && p.length === 3 && p[2] === "approval" && method === "PUT") {
      const fields = await req.json().catch(() => {
        throw new AppError("Invalid request details.");
      });
      return json(store.setApproval(p[1], fields));
    }
    if (p[0] === "tracks" && p[2] === "share" && method === "POST")
      return json(store.shareTrack(p[1], (await req.json()).enabled));
    if (p[0] === "upload" && method === "POST") {
      if (Number(req.headers.get("content-length")) > 51 * 1024 * 1024)
        throw new AppError("Maximum file size is 50 MB.", 413);
      const form = await req.formData(),
        file = form.get("file");
      if (!file || typeof file.arrayBuffer !== "function")
        throw new AppError("Choose an audio file.");
      const fields = Object.fromEntries(
        [...form.entries()].filter(([key]) => key !== "file"),
      );
      return json(
        store.addAudio({
          ...fields,
          filename: file.name,
          bytes: Buffer.from(await file.arrayBuffer()),
        }),
      );
    }
    if (
      p[0] === "versions" &&
      p.length === 3 &&
      p[2] === "track" &&
      method === "GET"
    )
      return json(store.getTrack(store.versionById(p[1]).track_id));
    if (p[0] === "versions" && p.length === 2 && method === "PATCH") {
      store.editVersion(p[1], await req.json());
      return json({ ok: true });
    }
    if (p[0] === "versions" && p.length === 3 && p[2] === "visualizers") {
      if (method === "GET") return json(store.listVisualizers(p[1]));
      if (method === "POST")
        return json(store.createVisualizer(p[1], await req.json()));
    }
    if (p[0] === "visualizers" && p.length === 2) {
      if (method === "GET") return json(store.visualizerById(p[1]));
      if (method === "PATCH")
        return json(store.updateVisualizer(p[1], await req.json()));
    }
    if (p[0] === "versions" && p.length === 3 && p[2] === "comments" && method === "GET")
      return json(store.versionComments(p[1]));
    if (p[0] === "versions" && p[2] === "comments" && method === "POST")
      return json(store.commentOnVersion(p[1], await req.json()));
    if (p[0] === "comments" && method === "PATCH") {
      store.resolveComment(p[1], (await req.json()).resolved);
      return json({ ok: true });
    }
    if (p[0] === "shared-projects" && method === "GET") {
      if (p.length === 2) return json(store.getSharedProject(p[1]));
      if (p.length === 4 && p[2] === "audio") {
        if (new URL(req.url).searchParams.has("download"))
          throw new AppError("This project link is for listening.", 403);
        return streamAudio(req, store.MEDIA_DIR, store.sharedProjectAudio(p[1], p[3]));
      }
    }
    if (p[0] === "shared") {
      if (p.length === 2 && method === "GET")
        return json(store.getShared(p[1]));
      if (p.length === 3 && p[2] === "comments" && method === "POST")
        return json(store.commentThroughLink(p[1], await req.json()));
    }
    if (p[0] === "audio" && method === "GET") {
      const url = new URL(req.url),
        token = url.searchParams.get("share"),
        download = url.searchParams.has("download");
      if (token) {
        const t = store.checkSharedVersion(token, p[1]);
        if (download && !t.downloads)
          throw new AppError("Downloads are disabled for this track.", 403);
      }
      return streamAudio(req, store.MEDIA_DIR, store.versionById(p[1]), download);
    }
    throw new AppError("Not found.", 404);
  } catch (e) {
    if (!e.status || e.status >= 500)
      console.error(JSON.stringify({ event: "afterbounce.api.error", method: req.method, status: e.status || 500 }));
    return jsonError(
      e.status ? e.message : "Something went wrong. Please try again.",
      e.status || 500,
    );
  }
}
function jsonError(error, status) {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as PUT,
  handle as DELETE,
};
