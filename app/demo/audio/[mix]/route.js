import { readFile } from "node:fs/promises";
import path from "node:path";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ mix: "original" }, { mix: "revision" }];
}
export async function GET(_request, { params }) {
  const { mix } = await params;
  if (mix !== "original" && mix !== "revision")
    return new Response(null, { status: 404 });
  const stem = mix === "revision" ? "final-master" : "drum-arrangement";
  const bytes = await readFile(path.join(process.cwd(), "samples", stem + ".wav"));
  return new Response(bytes, {
    headers: {
      "Content-Type": "audio/wav",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="Melody-to-master-${stem}.wav"`,
      "Cache-Control": "public, max-age=86400",
    },
  });
}
