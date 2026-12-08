import Lab from "./lab";
import { revisions } from "./worlds.mjs";
import { validIdea, clamp, defaultIdea } from "./lab-core.mjs";

export const metadata = {
  title: "Idea lab · Afterbounce",
  description:
    "Try 40 audio-reactive presets on Michelangelo’s Melody to master and review the full collection.",
};
export default async function Page({ searchParams }) {
  const q = await searchParams;
  return (
    <Lab
      initialId={validIdea(q?.idea ?? (q?.set === "remix" ? revisions[0] : defaultIdea))}
      initialRemix={q?.set === "remix"}
      initialTime={clamp(Number(q?.t) || 0, 0, 20)}
    />
  );
}
