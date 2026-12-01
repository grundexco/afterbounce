import VisualizerEditor from "../editor";
import { workspacePath } from "../../../lib/supabase/destination.js";
import { pageAccount } from "../../../lib/supabase/page-account.js";

export const metadata = { title: "Visualizer studio — Afterbounce" };

export default async function VisualizerPage({ params, searchParams }) {
  const { versionId } = await params;
  const account = await pageAccount(
    workspacePath("/visualizer/" + versionId, await searchParams),
  );
  return <VisualizerEditor versionId={versionId} hosted={Boolean(account)} />;
}
