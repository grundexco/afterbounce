import VisualizerEditor from "../editor";

export const metadata = { title: "Visualizer studio — Afterbounce" };
export default async function VisualizerPage({ params }) {
  const { versionId } = await params;
  return <VisualizerEditor versionId={versionId} />;
}
