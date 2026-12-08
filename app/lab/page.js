import Lab from "./lab";
import { validIdea, clamp } from "./lab-core.mjs";

export const metadata = {
  title: "Idea lab · Afterbounce",
  description:
    "Play 44 visual and release experiments on Michelangelo’s Melody to master. Keep the ones worth building.",
};
export default async function Page({ searchParams }) {
  const q = await searchParams;
  return <Lab initialId={validIdea(q?.idea)} initialTime={clamp(Number(q?.t) || 0, 0, 20)} />;
}
