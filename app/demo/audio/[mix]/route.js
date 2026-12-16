import { readFile } from "node:fs/promises";
import path from "node:path";

// WebKit probes with bytes=0-1 before it will seek or even start a WAV.
// Only the two public excerpts are addressable. Never use a requested file path.
const files = new Map([
  ["original", "drum-arrangement.wav"],
  ["revision", "final-master.wav"],
]);
export async function GET(request, { params }) {
  const filename = files.get((await params).mix);
  if (!filename) return new Response(null, { status: 404 });
  const bytes = await readFile(path.join(process.cwd(), "samples", filename));
  const size = bytes.length;
  const headers = new Headers({
    "Content-Type": "audio/wav",
    "Content-Length": String(size),
    "Accept-Ranges": "bytes",
    "Content-Disposition":
      'inline; filename="Melody-to-master-' + filename + '"',
    // A shared cache can serve a warmed 200 to the next Range probe.
    // Let the browser reuse the media without caching a full body at the edge.
    "Cache-Control": "private, max-age=86400",
    "Vercel-CDN-Cache-Control": "no-store",
  });
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
  if (!range || (!range[1] && !range[2]))
    return new Response(bytes, { headers });
  const start = range[1]
    ? Number(range[1])
    : Math.max(0, size - Number(range[2]));
  const end =
    range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (start > end || start >= size)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(bytes.subarray(start, end + 1), { status: 206, headers });
}
