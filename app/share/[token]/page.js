import { trackLinkTarget } from "../../../lib/track-link.mjs";
import "../listener.css";
import Workspace from "../../workspace";
import { isHostedMode } from "../../../lib/supabase/config.js";

export const metadata = {
  title: "Shared track · Afterbounce",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params, searchParams }) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const target = trackLinkTarget(query);
  return <Workspace key={JSON.stringify([token, target])} shareToken={token} initialTarget={target} hosted={isHostedMode()} />;
}
