import Workspace from "../workspace";
import { hasPublicConfig } from "../../lib/supabase/config.js";
import { demoListeningPath } from "../../lib/demo-listening.js";

export const metadata = { title: "Guest library — Afterbounce" };
export const dynamic = "force-dynamic";

export default function GuestLibrary() {
  return <Workspace guest canSignIn={hasPublicConfig()} showDemo={!!demoListeningPath()} />;
}
