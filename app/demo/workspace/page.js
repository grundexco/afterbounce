import { reviewMixes, sampleTrackId } from "../../../lib/sample-review.mjs";
import Workspace from "../../workspace";
import { hasPublicConfig } from "../../../lib/supabase/config.js";

export const metadata = { title: "Demo workspace — Afterbounce" };
export const dynamic = "force-dynamic";

export default async function DemoWorkspace({ searchParams }) {
  const query = await searchParams;
  if (query.track === sampleTrackId && reviewMixes.some(mix => mix.id === query.mix))
    return <Workspace guest sample sampleRole="producer" canSignIn={false} />;
  return <Workspace guest sample canSignIn={hasPublicConfig()} />;
}
