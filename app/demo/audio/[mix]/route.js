import { demoWav } from "../../../../lib/demo-audio.js";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ mix: "original" }, { mix: "revision" }];
}
export async function GET(_request, { params }) {
  const { mix } = await params;
  if (mix !== "original" && mix !== "revision")
    return new Response(null, { status: 404 });
  const bytes = demoWav(mix === "revision");
  return new Response(bytes, {
    headers: {
      "Content-Type": "audio/wav",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="Relay-${mix}.wav"`,
      "Cache-Control": "public, max-age=86400",
    },
  });
}
