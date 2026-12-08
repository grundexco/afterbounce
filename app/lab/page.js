import Lab from "./lab";
import { validIdea, clamp, defaultIdea, reviewSet } from "./lab-core.mjs";

export const metadata = {
  title: "Idea lab · Afterbounce",
  description:
    "Try 40 audio-reactive presets on Michelangelo’s Melody to master and review the full collection.",
};
export default async function Page({ searchParams }) {
  const q = await searchParams;
  const collection = reviewSet(q?.set);
  return (
    <Lab
      initialId={validIdea(q?.idea ?? collection?.ids[0] ?? defaultIdea)}
      initialSet={collection?.key}
      initialTime={clamp(Number(q?.t) || 0, 0, 20)}
    />
  );
}
