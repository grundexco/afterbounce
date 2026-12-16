import { readFile } from "node:fs/promises";
import { sketches } from "../../../../lib/demo-catalog.mjs";
import { bounceSketch } from "../../../../lib/demo-beats.mjs";
import path from "node:path";

// WebKit probes with bytes=0-1 before it will seek or even start a WAV.
// Only allowlisted public excerpts use disk. Demo project layers are synthesized on demand.
const files = new Map([
  ["original", "drum-arrangement.wav"],
  ["revision", "final-master.wav"],
]);
const demoLoops = new Map();
export async function GET(request, { params }) {
  const { mix } = await params;
  let filename = files.get(mix),
    bytes;
  if (filename) {
    const intro =
      new URL(request.url).searchParams.get("edition") === "opening";
    bytes = await readFile(
      path.join(process.cwd(), "samples", intro ? "opening" : "", filename),
    );
  } else {
    const match = /^loop-(\d)(?:-v(\d))?$/.exec(mix);
    const index = match ? Number(match[1]) : -1,
      song = sketches[index];
    const version = match?.[2]
      ? Number(match[2]) - 1
      : (song?.takes.length ?? 0) - 1;
    if (!song?.takes[version]) return new Response(null, { status: 404 });
    const key = index + "-" + version;
    if (!demoLoops.has(key)) {
      if (demoLoops.size >= 6) demoLoops.delete(demoLoops.keys().next().value);
      demoLoops.set(key, bounceSketch(index, version).bytes);
    }
    bytes = demoLoops.get(key);
    filename = song.title + " - " + song.takes[version].label + ".wav";
  }
  const size = bytes.length;
  const headers = new Headers({
    "Content-Type": "audio/wav",
    "Content-Length": String(size),
    "Accept-Ranges": "bytes",
    "Content-Disposition": 'inline; filename="Afterbounce-' + filename + '"',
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
