import ProjectRoom from "../../projects/room";
import { story } from "../../../lib/session-story.mjs";
import { trackLinkTarget } from "../../../lib/track-link.mjs";
export const metadata = { title: "Melody to master · Afterbounce" };
export default async function DemoProject({ searchParams }) {
  const query = await searchParams;
  const target = trackLinkTarget(query);
  const mix = story.find((m) => m.id === target?.mix);
  return (
    <ProjectRoom
      demo
      initial={{
        mix: mix?.id,
        at: target?.at != null && target.at < 20 ? target.at : undefined,
        clip: query.clip === "1",
      }}
    />
  );
}
