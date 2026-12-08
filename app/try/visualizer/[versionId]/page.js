import VisualizerEditor from "../../../visualizer/editor";

import { demoMasterId } from "../../../../lib/demo-master.mjs";

export const metadata = { title: "Guest visualizer — Afterbounce" };

export default async function GuestVisualizer({ params }) {
  const { versionId } = await params;
  return <VisualizerEditor versionId={versionId === "demo" ? demoMasterId : versionId} guest />;
}
