import PrivateSession from "../../private-session";
import VisualizerEditor from "../editor";
import { workspacePath } from "../../../lib/supabase/destination.js";
import { pageAccount } from "../../../lib/supabase/page-account.js";

export const metadata = { title: "Visualizer studio — Afterbounce" };

export default async function VisualizerPage({ params, searchParams }) {
  const { versionId } = await params;
  const account = await pageAccount(
    workspacePath("/visualizer/" + versionId, await searchParams),
  );
  if (!account) return <VisualizerEditor versionId={versionId} />;
  return (
    <PrivateSession accountId={account.id}>
      <VisualizerEditor versionId={versionId} hosted />
    </PrivateSession>
  );
}
