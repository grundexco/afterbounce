import Workspace from "../../workspace";
import { entrance, melodyId } from "../../../lib/sample-review.mjs";
import { trackLinkTarget } from "../../../lib/track-link.mjs";

export const metadata = { title: "Compare two mixes — Afterbounce" };

export default async function SampleRoom({ searchParams }) {
  const target = trackLinkTarget(await searchParams) || { mix: melodyId, at: entrance, message: "" };
  return <Workspace guest sample sampleRole="listener" canSignIn={false} initialTarget={target} />;
}
