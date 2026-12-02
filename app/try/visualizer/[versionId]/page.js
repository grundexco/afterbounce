import VisualizerEditor from "../../../visualizer/editor";

export const metadata = { title: "Guest visualizer — Afterbounce" };

export default async function GuestVisualizer({ params }) {
  const { versionId } = await params;
  return <VisualizerEditor versionId={versionId} guest />;
}
